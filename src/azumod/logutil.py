"""Log unico de la app: consola + <datos>/update.log (con rotacion)."""
from __future__ import annotations

import datetime
import os
import tempfile
import threading
import traceback
from pathlib import Path

from azumod import paths

_MAX_BYTES = 512 * 1024
_lock = threading.Lock()
_logfile: Path | None = None


def logfile() -> Path:
    global _logfile
    if _logfile is None:
        try:
            _logfile = paths.data_dir() / "update.log"
        except OSError:
            _logfile = Path(tempfile.gettempdir()) / "azumod-update.log"
    return _logfile


def _rotate(path: Path) -> None:
    try:
        if path.stat().st_size > _MAX_BYTES:
            os.replace(path, path.with_suffix(".log.1"))
    except OSError:
        pass


def log(msg) -> None:
    line = f"[{datetime.datetime.now():%Y-%m-%d %H:%M:%S}] {msg}"
    print(line)
    path = logfile()
    with _lock:
        _rotate(path)
        try:
            with open(path, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError:
            pass


def log_exc(prefix: str = "EXCEPCION") -> None:
    log(f"{prefix}:\n{traceback.format_exc()}")
