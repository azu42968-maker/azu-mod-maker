"""Mantiene la interfaz web (ui/index.html, app.js, styles.css, vendor/*.js, data/game-schemes.js) al dia
desde GitHub, sin recompilar el ejecutable.

Flujo:
  sync(log)     Hilo de fondo, despues de abrir la ventana. Baja web_manifest.json, descarga solo lo
                que cambio a <datos>/updates/web, verifica sha256 y lo deja "staged". Devuelve
                status="staged" para que la app muestre el aviso "reabre la app".
  seed()        Al arrancar, antes de cargar el index: si hay algo staged y verificado, lo copia a
                <datos>/engine.
  web_path(rel) Devuelve la copia de engine solo si el juego COMPLETO de archivos esta ahi
                (index.html necesita app.js/styles.css/vendor al lado); si no, None y la app usa los
                del paquete/ejecutable.

Seguridad:
  - Solo se bajan los archivos de WEB_FILES, solo desde BASE_URL (https).
  - Cada archivo se verifica contra el sha256 del manifest antes de usarse.
  - NO se sincroniza codigo Python: nada descargado se ejecuta como programa.
  - Nunca lanza excepciones hacia la app; sin internet simplemente no hace nada.

Cambios: las rutas ahora son relativas a src/azumod/ui (antes eran nombres sueltos en la raiz y,
tras mover la web a ui/, la sincronizacion quedo muerta: web_path() siempre devolvia None).

Variables de entorno:  AZU_NO_WEB_SYNC=1 (desactiva)   AZU_WEB_BASE=<url> (solo pruebas)
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import urllib.error
import urllib.request
from functools import lru_cache
from pathlib import Path

from azumod import paths
from azumod.fsutil import read_json, write_json

REPO = "azu42968-maker/azu-mod-maker"
BRANCH = "main"
BASE_URL = (os.environ.get("AZU_WEB_BASE")
            or f"https://raw.githubusercontent.com/{REPO}/{BRANCH}").rstrip("/")
REMOTE_UI_PREFIX = "src/azumod/ui"
MANIFEST_NAME = "web_manifest.json"
VERSION_FILE = "web_version.json"
WEB_FILES = ("index.html", "app.js", "styles.css", "vendor/codemirror.bundle.js", "vendor/jszip.min.js", "data/game-schemes.js")
TIMEOUT = 20
MAX_BYTES = 25 * 1024 * 1024
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_UA = {"User-Agent": "AzuModification-WebSync"}


# ---------------------------------------------------------------- rutas

def _engine_dir() -> Path:
    return paths.data_root() / "engine"


def _pending_dir() -> Path:
    return paths.data_root() / "updates" / "web"


def _bundled_dir() -> Path:
    return paths.ui_dir()


# ---------------------------------------------------------------- utilidades

def _sha_bytes(data: bytes) -> str:
    """sha256 normalizando CRLF->LF, para que Windows (autocrlf) y GitHub coincidan."""
    return hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()


def _sha_file(path) -> str:
    with open(path, "rb") as f:
        return _sha_bytes(f.read())


@lru_cache(maxsize=1)
def _bundled_hashes() -> dict:
    """sha de los archivos del paquete: no cambian durante la ejecucion, se calculan una vez."""
    out = {}
    for name in WEB_FILES:
        try:
            out[name] = _sha_file(_bundled_dir() / name)
        except OSError:
            out[name] = None
    return out


def _bundled_stamp() -> str:
    """Huella de la web incluida en el ejecutable. Si cambia (nuevo .exe), lo sincronizado con un
    ejecutable anterior deja de valer."""
    h = hashlib.sha256()
    for name in WEB_FILES:
        h.update((_bundled_hashes()[name] or "-").encode())
    return h.hexdigest()[:16]


def _valid_set(folder: Path):
    """Info de version si la carpeta tiene el juego completo de archivos; si no, None."""
    info = read_json(folder / VERSION_FILE, None)
    if not isinstance(info, dict) or not isinstance(info.get("files"), dict):
        return None
    for name in WEB_FILES:
        if name not in info["files"] or not (folder / name).is_file():
            return None
    return info


def _verified(folder: Path):
    """Como _valid_set, pero ademas comprueba el sha256 de cada archivo."""
    info = _valid_set(folder)
    if info is None:
        return None
    try:
        for name in WEB_FILES:
            if _sha_file(folder / name) != info["files"][name]:
                return None
    except OSError:
        return None
    return info


def _engine_set():
    """Info del engine si esta completo Y fue sembrado con este mismo ejecutable."""
    info = _valid_set(_engine_dir())
    if info is None or info.get("bundled") != _bundled_stamp():
        return None
    return info


def _check_url(url: str) -> None:
    if not url.startswith("https://") and not os.environ.get("AZU_WEB_BASE"):
        raise ValueError("solo se permiten URLs https")


def _fetch_json(url: str) -> dict:
    _check_url(url)
    with urllib.request.urlopen(urllib.request.Request(url, headers=_UA), timeout=TIMEOUT) as r:
        raw = r.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("manifest demasiado grande")
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("manifest invalido")
    return data


def _download(url: str, dest: Path) -> None:
    _check_url(url)
    dest.parent.mkdir(parents=True, exist_ok=True)
    size = 0
    with urllib.request.urlopen(urllib.request.Request(url, headers=_UA), timeout=TIMEOUT) as r, \
            open(dest, "wb") as f:
        while True:
            chunk = r.read(1 << 16)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_BYTES:
                raise ValueError("archivo demasiado grande")
            f.write(chunk)


def _parse_manifest(manifest: dict) -> dict:
    files = manifest.get("files")
    if not isinstance(files, dict):
        raise ValueError("el manifest no trae 'files'")
    wanted = {}
    for name in WEB_FILES:                       # solo nombres conocidos, nunca rutas del manifest
        # tambien acepta el nombre suelto del manifest viejo (codemirror.bundle.js)
        sha = str(files.get(name) or files.get(os.path.basename(name)) or "").lower()
        if not _SHA_RE.match(sha):
            raise ValueError(f"el manifest no tiene un sha256 valido para {name}")
        wanted[name] = sha
    return wanted


def _normalize_rel(relative_path: str) -> str:
    rel = relative_path.replace("\\", "/")
    return rel[3:] if rel.startswith("ui/") else rel


# ---------------------------------------------------------------- interfaz publica

def enabled() -> bool:
    return os.environ.get("AZU_NO_WEB_SYNC") != "1"


def current_version() -> str:
    info = _engine_set()
    return str(info.get("version") or "synced") if info else "bundled"


def web_path(relative_path: str):
    """Ruta sincronizada si existe el juego completo; None -> se usa la del paquete/ejecutable."""
    rel = _normalize_rel(relative_path)
    if rel not in WEB_FILES or _engine_set() is None:
        return None
    return str(_engine_dir() / rel)


def seed() -> None:
    """Aplica lo que quedo 'staged' en la sesion anterior. Nunca lanza."""
    try:
        pend = _pending_dir()
        info = _verified(pend)
        if info is None:
            return
        if info.get("bundled") != _bundled_stamp():
            shutil.rmtree(pend, ignore_errors=True)       # se bajo con otro ejecutable: se descarta
            return
        eng = _engine_dir()
        eng.mkdir(parents=True, exist_ok=True)
        version_file = eng / VERSION_FILE
        # Sin version_file el set cuenta como incompleto: si algo falla a medias, web_path()
        # devuelve None y la app usa el paquete.
        version_file.unlink(missing_ok=True)
        for name in WEB_FILES:
            dest = eng / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_name(dest.name + ".tmp")
            shutil.copy2(pend / name, tmp)
            os.replace(tmp, dest)
        write_json(version_file, info)
        shutil.rmtree(pend, ignore_errors=True)
    except Exception:
        pass


def sync(log=print) -> dict:
    if not enabled():
        return {"ok": True, "status": "disabled", "version": current_version()}

    part = Path(str(_pending_dir()) + ".part")
    try:
        manifest = _fetch_json(f"{BASE_URL}/{MANIFEST_NAME}")
        wanted = _parse_manifest(manifest)
        version = str(manifest.get("version") or "")[:40]

        # Lo que la app esta usando ahora (engine si esta completo, si no el del paquete)
        use_engine = _engine_set() is not None
        in_use = _engine_dir() if use_engine else _bundled_dir()
        local = {}
        for name in WEB_FILES:
            if use_engine:
                p = in_use / name
                local[name] = _sha_file(p) if p.is_file() else None
            else:
                local[name] = _bundled_hashes()[name]

        if all(local[n] == wanted[n] for n in WEB_FILES):
            shutil.rmtree(_pending_dir(), ignore_errors=True)
            return {"ok": True, "status": "up-to-date", "version": current_version()}

        stamp = _bundled_stamp()
        pend = _verified(_pending_dir())
        if pend and pend["files"] == wanted and pend.get("bundled") == stamp:
            return {"ok": True, "status": "staged", "version": version}

        shutil.rmtree(part, ignore_errors=True)
        part.mkdir(parents=True)
        for name in WEB_FILES:
            dest = part / name
            if local[name] == wanted[name]:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(in_use / name, dest)
                continue
            log(f"[web-sync] descargando {name}")
            _download(f"{BASE_URL}/{REMOTE_UI_PREFIX}/{name}", dest)
            if _sha_file(dest) != wanted[name]:
                raise ValueError(f"{name}: el sha256 no coincide con el manifest")
        write_json(part / VERSION_FILE, {"version": version, "files": wanted, "bundled": stamp})
        shutil.rmtree(_pending_dir(), ignore_errors=True)
        _pending_dir().parent.mkdir(parents=True, exist_ok=True)
        os.replace(part, _pending_dir())
        log(f"[web-sync] version {version} lista; se aplica al reabrir")
        return {"ok": True, "status": "staged", "version": version}

    except urllib.error.HTTPError as e:
        return {"ok": False, "status": "error", "message": f"HTTP {e.code} al consultar {e.url}",
                "version": current_version()}
    except urllib.error.URLError as e:
        return {"ok": False, "status": "offline", "message": str(e.reason), "version": current_version()}
    except Exception as e:
        return {"ok": False, "status": "error", "message": str(e), "version": current_version()}
    finally:
        shutil.rmtree(part, ignore_errors=True)
