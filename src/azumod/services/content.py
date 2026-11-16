"""PreRenders y SpriteTypes del usuario (carpetas en <datos>) + semilla desde lo incluido en la app."""
from __future__ import annotations

import base64
import binascii
import os
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path

from azumod import paths

MIME_BY_EXT = {".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}
EXT_BY_MIME = {"image/svg+xml": ".svg", "image/png": ".png", "image/jpeg": ".jpg"}
MAX_PRERENDER_BYTES = 25 * 1024 * 1024

_BAD_CHARS = re.compile(r'[\\/:*?"<>|]+')
_DATA_URL = re.compile(r"^data:([^;,]+);base64,(.*)$", re.S)


def prerenders_dir() -> Path:
    return paths.data_dir("PreRenders")


def sprite_types_dir() -> Path:
    return paths.data_dir("SpriteTypes")


def safe_type(sprite_type) -> str:
    """Nombre de carpeta seguro. Antes '..' pasaba tal cual y salia de la carpeta de PreRenders."""
    return _BAD_CHARS.sub("_", (sprite_type or "color").strip()).strip(". ") or "color"


def _type_dir(sprite_type) -> Path:
    path = prerenders_dir() / safe_type(sprite_type)
    path.mkdir(parents=True, exist_ok=True)
    return path


# ------------------------------------------------------------------ PreRenders

class _PreRenderCache:
    """dataUrl por archivo, invalidado por (mtime, tamano).

    Abrir la galeria leia y codificaba en base64 TODOS los SVG (decenas de MB) en cada apertura;
    ahora solo se re-codifica lo que cambio."""

    def __init__(self):
        self._lock = threading.Lock()
        self._items: dict[str, tuple] = {}

    def data_url(self, path: str, mime: str, seen: set):
        try:
            st = os.stat(path)
        except OSError:
            return None
        key = (st.st_mtime_ns, st.st_size)
        seen.add(path)
        with self._lock:
            hit = self._items.get(path)
            if hit and hit[0] == key:
                return hit[1]
        try:
            with open(path, "rb") as f:
                raw = f.read()
        except OSError:
            return None
        url = f"data:{mime};base64," + base64.b64encode(raw).decode("ascii")
        with self._lock:
            self._items[path] = (key, url)
        return url

    def prune(self, seen: set):
        with self._lock:
            for k in [k for k in self._items if k not in seen]:
                del self._items[k]


_cache = _PreRenderCache()


def list_prerenders(sprite_type=None) -> list:
    base = prerenders_dir()
    if sprite_type:
        type_keys = [sprite_type]
    else:
        try:
            type_keys = sorted(e.name for e in os.scandir(base) if e.is_dir())
        except OSError:
            type_keys = []

    results, seen = [], set()
    for type_key in type_keys:
        folder = base / safe_type(type_key)
        try:
            entries = sorted(e.name for e in os.scandir(folder) if e.is_file())
        except OSError:
            continue
        for filename in entries:
            mime = MIME_BY_EXT.get(os.path.splitext(filename)[1].lower())
            if not mime:
                continue
            url = _cache.data_url(str(folder / filename), mime, seen)
            if url is not None:
                results.append({"filename": filename, "spriteType": type_key, "dataUrl": url})
    if not sprite_type:
        _cache.prune(seen)                      # solo en listados completos: no olvidar otros tipos
    return results


def save_prerender(data_url, filename, sprite_type) -> dict:
    m = _DATA_URL.match(data_url or "")
    if not m:
        raise ValueError("data_url invalida")
    mime, payload = m.group(1).lower(), m.group(2)
    try:
        raw = base64.b64decode(payload, validate=False)
    except (binascii.Error, ValueError) as e:
        raise ValueError(f"data_url invalida: {e}") from e
    if len(raw) > MAX_PRERENDER_BYTES:
        raise ValueError("el archivo es demasiado grande")

    safe_name = _BAD_CHARS.sub("", (filename or "sprite").strip()).rstrip(". ") or "sprite"
    stem, ext = os.path.splitext(safe_name)
    if ext.lower() not in MIME_BY_EXT:
        ext = EXT_BY_MIME.get(mime)
        if ext is None:
            raise ValueError("formato no soportado (usa SVG, PNG o JPG)")
        stem, safe_name = safe_name, safe_name + ext

    folder = _type_dir(sprite_type)
    candidate, i = safe_name, 1
    while True:
        try:
            with open(folder / candidate, "xb") as f:      # 'x': nunca pisa un archivo existente
                f.write(raw)
            break
        except FileExistsError:
            candidate = f"{stem} ({i}){ext}"
            i += 1
    return {"filename": candidate, "spriteType": sprite_type}


def delete_prerender(sprite_type, filename) -> bool:
    fpath = _type_dir(sprite_type) / os.path.basename(filename or "")
    try:
        if fpath.is_file():
            fpath.unlink()
            return True
    except OSError:
        pass
    return False


# ------------------------------------------------------------------ SpriteTypes

def list_custom_sprite_types() -> list:
    results = []
    try:
        names = sorted(e.name for e in os.scandir(sprite_types_dir())
                       if e.is_file() and e.name.lower().endswith(".xml"))
    except OSError:
        return results
    for filename in names:
        entry = {"filename": filename, "name": os.path.splitext(filename)[0]}
        try:
            entry["xml"] = (sprite_types_dir() / filename).read_text(encoding="utf-8", errors="replace")
        except OSError as e:
            entry["error"] = str(e)
        results.append(entry)
    return results


def save_sprite_type_xml(xml_text, name) -> dict:
    safe = _BAD_CHARS.sub("", (name or "").strip()).rstrip(". ") or "SpriteType"
    filename = safe if safe.lower().endswith(".xml") else safe + ".xml"
    path = sprite_types_dir() / filename
    from azumod.fsutil import atomic_write_text
    atomic_write_text(path, xml_text)
    return {"filename": filename, "path": str(path)}


def open_folder(path) -> str:
    path = str(path)
    try:
        if paths.IS_WIN:
            os.startfile(path)                       # type: ignore[attr-defined]
        elif paths.IS_MAC:
            subprocess.Popen(["open", path])
        else:
            subprocess.Popen(["xdg-open", path])
    except OSError:
        pass
    return path


# ------------------------------------------------------------------ semilla incluida en la app

def _bundled(name: str) -> Path | None:
    base = paths.package_dir().parent if paths.FROZEN else paths.project_root()
    folder = base / name if base else None
    return folder if folder and folder.is_dir() else None


def _seed_tree(src_root: Path, dest_root: Path, only_ext: tuple | None = None) -> int:
    """Copia lo que falte (nunca pisa). Devuelve cuantos archivos copio."""
    copied = 0
    for dirpath, _dirs, files in os.walk(src_root):
        rel = Path(dirpath).relative_to(src_root)
        for name in files:
            if only_ext and not name.lower().endswith(only_ext):
                continue
            dest = dest_root / rel / name
            if dest.exists():
                continue
            try:
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp = dest.with_name(dest.name + ".part")   # copia atomica: la galeria nunca lee un SVG a medias
                shutil.copy2(Path(dirpath) / name, tmp)
                os.replace(tmp, dest)
                copied += 1
            except OSError:
                pass
    return copied


def seed_bundled() -> int:
    """Se llama en segundo plano: ya no retrasa la apertura de la ventana."""
    total = 0
    pr = _bundled("PreRenders")
    if pr:
        total += _seed_tree(pr, prerenders_dir())
    st = _bundled("SpriteTypes")
    if st:
        total += _seed_tree(st, sprite_types_dir(), only_ext=(".xml",))
    return total
