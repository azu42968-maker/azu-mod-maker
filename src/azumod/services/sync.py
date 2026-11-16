"""Mantiene PreRenders/ y SpriteTypes/ al dia descargandolos desde GitHub (en vez de empaquetarlos).

  * Incremental: compara el commit remoto con el guardado y baja SOLO archivos nuevos o
    modificados (desde raw.githubusercontent.com fijado al SHA del commit, sin cache vieja).
    Cada archivo se verifica con su SHA de git.
  * Consulta barata: el commit se pide con ETag (If-None-Match). Un "no hay cambios" es un 304
    que NO cuenta contra el limite de 60 consultas/hora de la API sin autenticar.
  * Descargas con gzip (los SVG pesan ~5-10 veces menos) y 4 hilos.
  * Nunca pisa archivos propios: si en disco ya hay un archivo con ese nombre que no instalo
    este modulo y su contenido es distinto, lo deja como esta (si es identico lo adopta).
  * Solo borra lo que el propio modulo instalo y que ya no existe en el repo.
  * Sin conexion / rate limit / error: falla en silencio, la app sigue igual.

Solo libreria estandar. (urllib: respeta los proxies del sistema, a diferencia de http.client.)
"""
from __future__ import annotations

import gzip
import hashlib
import io
import json
import os
import threading
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path, PurePosixPath

from azumod.fsutil import atomic_write_bytes, read_json, write_json

OWNER = "azu42968-maker"
REPO = "azu-mod-maker"
BRANCH = "main"

# AZU_SYNC_API / AZU_SYNC_RAW: solo para pruebas locales (permiten http://127.0.0.1)
_TEST_API = os.environ.get("AZU_SYNC_API")
_TEST_RAW = os.environ.get("AZU_SYNC_RAW")
_API = (_TEST_API or f"https://api.github.com/repos/{OWNER}/{REPO}").rstrip("/")
_RAW = (_TEST_RAW or f"https://raw.githubusercontent.com/{OWNER}/{REPO}").rstrip("/")
_ALLOWED_HOSTS = ("api.github.com", "raw.githubusercontent.com")
_UA = "AzuModification-Sync/2.0"
MAX_FILE_BYTES = 50 * 1024 * 1024
TIMEOUT = 30
WORKERS = 4


class SyncError(Exception):
    pass


def _git_blob_sha(data: bytes) -> str:
    h = hashlib.sha1()
    h.update(b"blob %d\0" % len(data))
    h.update(data)
    return h.hexdigest()


def _check_url(url: str) -> None:
    if _TEST_API or _TEST_RAW:
        return
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in _ALLOWED_HOSTS:
        raise SyncError(f"Host no permitido: {parsed.hostname}")


def _read_capped(resp, gz: bool) -> bytes:
    raw = resp.read(MAX_FILE_BYTES + 1)
    if len(raw) > MAX_FILE_BYTES:
        raise SyncError("supera el tamano maximo permitido")
    if gz:
        try:
            with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
                raw = f.read(MAX_FILE_BYTES + 1)          # tope tambien descomprimido (anti zip-bomb)
        except OSError as e:
            raise SyncError(f"respuesta gzip invalida: {e}") from e
        if len(raw) > MAX_FILE_BYTES:
            raise SyncError("supera el tamano maximo permitido")
    return raw


def _http_get(url: str, accept: str | None = None, etag: str | None = None):
    """-> (cuerpo, etag). Cuerpo None si el servidor respondio 304 (sin cambios)."""
    _check_url(url)
    headers = {"User-Agent": _UA, "Accept-Encoding": "gzip"}
    if accept:
        headers["Accept"] = accept
    if etag:
        headers["If-None-Match"] = etag
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=TIMEOUT) as r:
            body = _read_capped(r, r.headers.get("Content-Encoding", "").lower() == "gzip")
            return body, r.headers.get("ETag")
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return None, etag
        if e.code in (403, 429):
            raise SyncError("GitHub limito las consultas (rate limit); se reintenta en el proximo arranque.") from e
        raise SyncError(f"GitHub respondio {e.code} para {url}") from e
    except urllib.error.URLError as e:
        raise SyncError(f"Sin conexion a GitHub: {e.reason}") from e


class ContentSync:
    """prerenders_dir / sprite_types_dir: carpetas destino. state_dir: donde se guarda el manifest."""

    def __init__(self, prerenders_dir, sprite_types_dir, state_dir):
        self.roots = {"PreRenders": Path(prerenders_dir), "SpriteTypes": Path(sprite_types_dir)}
        self._resolved = {k: v.resolve() for k, v in self.roots.items()}
        self.state_dir = Path(state_dir)
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.manifest_path = self.state_dir / "content_manifest.json"
        self._lock = threading.Lock()

    # ---- manifest ----
    def _load(self) -> dict:
        m = read_json(self.manifest_path, None)
        if not isinstance(m, dict) or not isinstance(m.get("files"), dict):
            return {"commit": None, "etag": None, "files": {}}
        return m

    def _save(self, m: dict) -> None:
        write_json(self.manifest_path, m, indent=1)

    # ---- repo path -> disco (None = ignorar) ----
    def _dest_for(self, repo_path: str) -> Path | None:
        p = PurePosixPath(repo_path)
        if p.is_absolute() or ".." in p.parts or len(p.parts) < 2 or p.parts[0] not in self.roots:
            return None
        dest = self.roots[p.parts[0]].joinpath(*p.parts[1:])
        try:
            dest.resolve().relative_to(self._resolved[p.parts[0]])
        except ValueError:
            return None
        return dest

    # ---- GitHub ----
    def _remote_commit(self, etag: str | None):
        """-> (sha | None si no cambio, etag)"""
        body, new_etag = _http_get(f"{_API}/commits/{BRANCH}", accept="application/vnd.github.sha", etag=etag)
        if body is None:
            return None, new_etag
        sha = body.decode("ascii", "ignore").strip()
        if len(sha) != 40:
            raise SyncError("Respuesta inesperada de GitHub al consultar el commit.")
        return sha, new_etag

    def _remote_files(self, commit: str) -> dict:
        body, _ = _http_get(f"{_API}/git/trees/{commit}?recursive=1")
        data = json.loads(body)
        if data.get("truncated"):
            raise SyncError("El arbol del repo es demasiado grande para listarlo de una vez.")
        return {e["path"]: {"sha": e["sha"], "size": e.get("size", 0)}
                for e in data.get("tree", [])
                if e.get("type") == "blob" and self._dest_for(e["path"]) is not None}

    def _plan(self, remote: dict, files: dict):
        """-> (a_descargar, a_borrar). Adopta en `files` lo que ya esta en disco identico al repo."""
        to_get = []
        for path, info in remote.items():
            dest = self._dest_for(path)
            if files.get(path) == info["sha"] and dest.exists():
                continue
            if path not in files and dest.exists():
                try:
                    same = _git_blob_sha(dest.read_bytes()) == info["sha"]
                except OSError:
                    same = False
                if same:
                    files[path] = info["sha"]          # ya estaba (ej. venia en un .exe viejo)
                continue                               # distinto y no es nuestro -> es del usuario
            to_get.append(path)
        return to_get, [p for p in files if p not in remote]

    def _all_present(self, files: dict) -> bool:
        for p in files:
            dest = self._dest_for(p)
            if dest is None or not dest.exists():
                return False
        return True

    # ---- API ----
    def sync(self, progress=None) -> dict:
        """Chequea y actualiza. Seguro de llamar en cada arranque (hilo aparte)."""
        if not self._lock.acquire(blocking=False):
            return {"ok": False, "message": "Ya hay una sincronizacion en curso."}
        try:
            m = self._load()
            files = dict(m["files"])

            have_all = bool(m.get("commit")) and self._all_present(files)
            commit, etag = self._remote_commit(m.get("etag") if have_all else None)
            if commit is None:                          # 304: nada cambio en el repo
                return {"ok": True, "updated": 0, "removed": 0, "failed": [], "commit": m.get("commit")}
            if commit == m.get("commit") and have_all:
                self._save({**m, "etag": etag})
                return {"ok": True, "updated": 0, "removed": 0, "failed": [], "commit": commit}

            remote = self._remote_files(commit)
            to_get, to_del = self._plan(remote, files)
            total, done, failed = len(to_get), 0, []

            def fetch(path):
                dest = self._dest_for(path)
                data, _ = _http_get(f"{_RAW}/{commit}/{urllib.parse.quote(path)}")   # espacios/parentesis
                if _git_blob_sha(data) != remote[path]["sha"]:
                    raise SyncError("el contenido no coincide con el SHA esperado")
                atomic_write_bytes(dest, data)

            with ThreadPoolExecutor(max_workers=WORKERS) as pool:
                futs = {pool.submit(fetch, p): p for p in to_get}
                for fut in as_completed(futs):
                    p = futs[fut]
                    try:
                        fut.result()
                        files[p] = remote[p]["sha"]
                    except Exception as e:
                        failed.append(f"{p}: {e}")
                    done += 1
                    if progress:
                        try:
                            progress(done, total, p)
                        except Exception:
                            pass

            removed = 0
            for p in to_del:                            # solo lo que instalo este modulo
                dest = self._dest_for(p)
                try:
                    if dest is not None and dest.is_file():
                        dest.unlink()
                        removed += 1
                except OSError:
                    pass
                files.pop(p, None)

            # con fallos NO avanzamos el commit ni el etag: el proximo arranque reintenta lo que falte
            self._save({"commit": None if failed else commit, "etag": None if failed else etag, "files": files})
            return {"ok": not failed, "updated": total - len(failed), "removed": removed,
                    "failed": failed, "commit": commit}
        except SyncError as e:
            return {"ok": False, "message": str(e)}
        except Exception as e:                          # nunca debe romper la app
            return {"ok": False, "message": f"{type(e).__name__}: {e}"}
        finally:
            self._lock.release()
