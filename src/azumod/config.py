from __future__ import annotations

import threading
from pathlib import Path

from azumod import paths
from azumod.fsutil import read_json, write_json

_lock = threading.Lock()


def get_config_dir() -> Path:
    return paths.data_dir()


def _config_file() -> Path:
    return paths.data_root() / "config.json"


def _read() -> dict:
    data = read_json(_config_file(), {})
    return data if isinstance(data, dict) else {}


def _set(key: str, value) -> None:
    with _lock:
        data = _read()
        data[key] = value
        write_json(_config_file(), data)


def _clear(key: str) -> None:
    with _lock:
        data = _read()
        if key in data:
            del data[key]
            write_json(_config_file(), data)


def get_saved_brawlhalla_path() -> Path | None:
    raw = _read().get("brawlhalla_dir")
    if not raw:
        return None
    p = Path(raw)
    return p if p.is_dir() else None


def set_brawlhalla_path(path) -> None:
    _set("brawlhalla_dir", str(path))


def clear_brawlhalla_path() -> None:
    _clear("brawlhalla_dir")


def get_box_name() -> str | None:
    """Nombre del distrobox donde se ejecuta la app (ver services/box.py)."""
    raw = _read().get("distrobox")
    return raw if isinstance(raw, str) and raw.strip() else None


def set_box_name(name) -> None:
    _set("distrobox", str(name).strip())


def clear_box_name() -> None:
    _clear("distrobox")
