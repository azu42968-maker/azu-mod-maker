"""Rutas de la app: UN solo lugar para saber donde viven los datos y los recursos.

Antes esta logica estaba copiada en main, config, installer, updater y websync.
"""
from __future__ import annotations

import os
import sys
from functools import lru_cache
from pathlib import Path

APP_NAME = "AzuModification"
IS_WIN = sys.platform.startswith("win")
IS_MAC = sys.platform == "darwin"
FROZEN = hasattr(sys, "_MEIPASS")


@lru_cache(maxsize=1)
def data_root() -> Path:
    """Carpeta de datos del usuario.

    Linux:   $XDG_DATA_HOME/AzuModification (por defecto ~/.local/share/AzuModification)
    Windows: %APPDATA%\\AzuModification
    macOS:   ~/Library/Application Support/AzuModification
    """
    if IS_WIN:
        base = os.getenv("APPDATA") or os.path.expanduser("~")
    elif IS_MAC:
        base = os.path.expanduser("~/Library/Application Support")
    else:
        base = os.getenv("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return Path(base) / APP_NAME


def data_dir(*parts: str) -> Path:
    """data_root()/parts..., creada si no existe."""
    path = data_root().joinpath(*parts)
    path.mkdir(parents=True, exist_ok=True)
    return path


def package_dir() -> Path:
    """Carpeta del paquete azumod (tambien dentro del .exe: PyInstaller la recrea en _MEIPASS)."""
    return Path(__file__).resolve().parent


def ui_dir() -> Path:
    return package_dir() / "ui"


def defaults_dir() -> Path:
    return package_dir() / "data"


def project_root() -> Path | None:
    """Raiz del repo cuando se corre desde el codigo fuente (src/azumod -> repo). None en el .exe."""
    if FROZEN:
        return None
    return package_dir().parent.parent


def exe_dir() -> Path:
    """Carpeta del ejecutable (en el .exe) o del paquete (en desarrollo)."""
    if FROZEN:
        return Path(sys.executable).resolve().parent
    return package_dir()
