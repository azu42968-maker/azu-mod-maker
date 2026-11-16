"""Identificadores ofuscados de BrawlhallaAir.swf (clase, vector, array y team props).

- Valores por defecto: src/azumod/data/identifiers.json (viaja dentro del exe, solo lectura).
- Valores actualizados: carpeta de datos del usuario (escribible, tiene prioridad).

La app nunca reescribe su propio codigo fuente. El resultado se cachea en memoria y se
invalida solo cuando cambia alguno de los dos archivos (antes se releian ambos del disco
varias veces por cada instalacion).
"""
from __future__ import annotations

import os
import threading
from pathlib import Path

from azumod import paths
from azumod.fsutil import read_json, write_json

_lock = threading.Lock()
_cache: dict = {"key": None, "data": None}


def _defaults_file() -> Path:
    return paths.defaults_dir() / "identifiers.json"


def _user_file() -> Path:
    return paths.data_root() / "identifiers.json"


def user_file_exists() -> bool:
    return _user_file().is_file()


def _stamp(path: Path):
    try:
        st = path.stat()
        return (st.st_mtime_ns, st.st_size)
    except OSError:
        return None


def load() -> dict:
    files = (_defaults_file(), _user_file())
    key = tuple(_stamp(f) for f in files)
    with _lock:
        if _cache["key"] != key or _cache["data"] is None:
            data = {}
            for f in files:
                part = read_json(f, {})
                if isinstance(part, dict):
                    data.update(part)
            _cache["key"], _cache["data"] = key, data
        return dict(_cache["data"])


def get_identifiers():
    """(class, vector, array)."""
    d = load()
    return d["class"], d["vector"], d["array"]


def get_team_props() -> dict:
    """Dict slot -> identificador. Conserva el orden del JSON."""
    return dict(load().get("team", {}))


def save(cls, vec, arr, team) -> bool:
    """Guarda los identificadores nuevos. True si hubo cambios."""
    new = {"class": cls, "vector": vec, "array": arr, "team": dict(team)}
    path = _user_file()
    if read_json(path, None) == new:
        return False
    write_json(path, new)  # atomico
    return True
