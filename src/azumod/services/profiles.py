"""Perfiles de instalacion: el normal (swf del juego) y "gamebanana" (copia aislada del swf)."""
from __future__ import annotations

import shutil
from pathlib import Path

from azumod import paths
from azumod.services import installer as inj


def gamebanana_dir() -> Path:
    return paths.data_dir("GameBananaBuild")


def gamebanana_swf_path() -> Path:
    return gamebanana_dir() / inj.SWF_NAME


def ensure_gamebanana_swf(swf_path_override=None) -> Path:
    """Copia limpia del UI_MainMenu.swf del juego (usa el .bak si ya esta parcheado)."""
    target = gamebanana_swf_path()
    if target.exists():
        return target
    real = Path(swf_path_override) if swf_path_override else inj.find_brawlhalla_swf()
    if real is None:
        raise FileNotFoundError(
            "No pude encontrar UI_MainMenu.swf automaticamente para crear el build de "
            "GameBanana. Indica la ruta a mano.")
    backup = real.with_suffix(real.suffix + ".bak")
    shutil.copy2(backup if backup.exists() else real, target)
    return target


def resolve(profile, swf_path=None):
    """(base_dir, swf) segun el perfil."""
    if profile == "gamebanana":
        return str(gamebanana_dir()), str(ensure_gamebanana_swf(swf_path))
    return str(paths.data_dir()), swf_path


def base_dir_for(profile) -> str:
    """Solo la carpeta de estado (no crea el swf de GameBanana)."""
    return str(gamebanana_dir() if profile == "gamebanana" else paths.data_dir())


def reset_gamebanana() -> dict:
    gb = gamebanana_dir()
    try:
        for target in (gamebanana_swf_path(), gb / "installed_schemes.json", gb / "installed_team_schemes.json",
                       gb / "export" / "MultiColorSwap.pcode", gb / "export" / "TeamColorSwap.pcode"):
            target.unlink(missing_ok=True)
        return {"success": True, "message": "Build de GameBanana reseteado. La proxima vez que instales "
                                            "un color se crea de nuevo, limpio."}
    except OSError as e:
        return {"success": False, "message": f"Fallo el reseteo del build de GameBanana: {e}"}


def regenerate_gamebanana_swf(swf_path_override=None) -> Path:
    for p in (gamebanana_swf_path(), Path(str(gamebanana_swf_path()) + ".bak")):
        p.unlink(missing_ok=True)
    return ensure_gamebanana_swf(swf_path_override)
