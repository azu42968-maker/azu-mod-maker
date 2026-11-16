"""Colores instalados: estado en disco + operaciones (instalar, quitar, resetear, reinyectar).

Reemplaza a public.py. Cambios respecto a la version anterior:
  * Escrituras atomicas (un corte de luz ya no vacia installed_schemes.json) y, si el JSON
    esta corrupto, se guarda una copia .corrupt en vez de tratarlo como "no hay nada".
  * Un lock global: dos clicks seguidos ya no pueden correr FFDec dos veces sobre el mismo swf.
  * "Resetear" ya no exige tener FFDec (solo copia el backup).
  * Los 5 bloques copy-paste de inyeccion/mensajes son uno solo (_finish).
  * Sin pipeline CLI legacy (Pillow, input(), pushbyte_map.json): la app nunca lo usaba.
"""
from __future__ import annotations

import os
import re
import shutil
import threading
from pathlib import Path

from azumod import config
from azumod.fsutil import atomic_write_text, read_json, write_json
from azumod.logutil import log as _app_log
from azumod.services import identifiers
from azumod.services import installer as inj
from azumod.services.pcode import (
    TEAM_SLOT_LABELS, TEAM_SLOT_ORDER, build_combined_pcode,
    colors_from_xml_dict, parse_scheme_xml,
)

VERBOSE_LOG = os.environ.get("AZUMOD_VERBOSE", "") == "1"
LOCK = threading.RLock()

OLD_COLOR_NAMES = [
    "Blue", "Yellow", "Green", "Brown", "Purple", "Orange", "Cyan", "Sunset",
    "Gray", "Pink", "Red", "In Love", "Heartfelt", "Lucky Clover",
    "Clover Patch", "Verdant Bloom", "Hibiscus", "OG", "Raven Honor",
    "Bifrost", "Art Deco", "Blood Moon", "Heatwave", "Pool Party",
    "Home Team", "Team Reunion", "Haunting", "Ghoulish", "Gala",
    "Winter Holiday", "Holly Jolly", "Soul Fire", "Synthwave",
    "Frozen Forest", "Coat of Lions", "Starlight", "Willow Leaves",
    "Pact of Poison", "Darkheart", "Armageddon", "Kirakira",
    "Ancient Curse", "Neon Hanafuda", "Dragon Fire", "tint glass", "White", "Black",
    "Skyforged", "Goldforged", "Crystalforged", "RGB", "CMYK", "Blacklight",
    "Community V1", "Community V2", "Community V3", "ES", "ES 2", "ES 3", "ES 4", "ES 5",
    "ES 6", "ES 7", "Guild",
]

PUSHBYTE_RANGE_START = OLD_COLOR_NAMES.index("Soul Fire") + 1
PUSHBYTE_RANGE_END = OLD_COLOR_NAMES.index("CMYK") + 1
HIDDEN_PUSHBYTE_NAMES = {"White", "Black", "Skyforged", "Goldforged", "Crystalforged"}
HIDE_TEAM_COLORS = True
DEV_MODE_PASSCODE = "200922"


def _silent(*_a, **_k):
    pass


def _quiet(log):
    return log if VERBOSE_LOG else _silent


# ------------------------------------------------------------------ modo developer

def _dev_flag() -> Path:
    return config.get_config_dir() / "dev_mode.flag"


def is_dev_mode_unlocked() -> bool:
    try:
        return _dev_flag().exists()
    except OSError:
        return False


def unlock_dev_mode(code):
    if (code or "").strip() != DEV_MODE_PASSCODE:
        return {"success": False, "message": "Codigo incorrecto."}
    try:
        _dev_flag().write_text("1", encoding="utf-8")
    except OSError as e:
        return {"success": False, "message": f"No se pudo guardar: {e}"}
    return {"success": True, "message": "Modo developer activado: todos los colores disponibles."}


def lock_dev_mode() -> None:
    try:
        _dev_flag().unlink(missing_ok=True)
    except OSError:
        pass


def get_allowed_pushbytes() -> list:
    if is_dev_mode_unlocked():
        return list(range(1, len(OLD_COLOR_NAMES) + 1))
    return [i for i in range(PUSHBYTE_RANGE_START, PUSHBYTE_RANGE_END + 1)
            if OLD_COLOR_NAMES[i - 1] not in HIDDEN_PUSHBYTE_NAMES]


def get_pushbyte_options() -> list:
    return [{"pushbyte": i, "name": OLD_COLOR_NAMES[i - 1]} for i in get_allowed_pushbytes()]


def old_color_name(pushbyte_num: int) -> str:
    idx = pushbyte_num - 1
    return OLD_COLOR_NAMES[idx] if 0 <= idx < len(OLD_COLOR_NAMES) else "Unknown (out of range)"


def get_team_slot_options() -> list:
    if HIDE_TEAM_COLORS and not is_dev_mode_unlocked():
        return []
    return [{"slot": s, "label": TEAM_SLOT_LABELS.get(s, s)} for s in TEAM_SLOT_ORDER]


# ------------------------------------------------------------------ almacen en disco

def _store(base_dir, name: str) -> str:
    return os.path.join(base_dir, name)


def load_installed_schemes(store_path) -> dict:
    if not os.path.exists(store_path):
        return {}
    data = read_json(store_path, None)
    if isinstance(data, dict):
        return data
    try:                                  # corrupto: lo apartamos para no perderlo al sobrescribir
        shutil.copy2(store_path, f"{store_path}.corrupt")
        _app_log(f"[!] {store_path} estaba corrupto; copia en {store_path}.corrupt")
    except OSError:
        pass
    return {}


def save_installed_schemes(store_path, installed: dict) -> None:
    write_json(store_path, installed)     # atomico


def _clean_normal(installed: dict) -> dict:
    ok = {}
    for name, e in installed.items():
        if isinstance(e, dict) and isinstance(e.get("pushbyte"), int) and isinstance(e.get("colors"), list):
            ok[name] = e
        else:
            _app_log(f'[!] Entrada invalida en installed_schemes.json, se ignora: "{name}"')
    return ok


def _clean_team(installed: dict) -> dict:
    return {s: e for s, e in installed.items()
            if isinstance(e, dict) and isinstance(e.get("colors"), list)}


def write_combined_pcode(base_dir, cls, vec, arr, log=_silent) -> str:
    normal = _clean_normal(load_installed_schemes(_store(base_dir, "installed_schemes.json")))
    team = _clean_team(load_installed_schemes(_store(base_dir, "installed_team_schemes.json")))
    pcode = build_combined_pcode(cls, vec, arr, normal, team, identifiers.get_team_props(), on_skip=log)
    output_path = os.path.join(base_dir, "export", "MultiColorSwap.pcode")
    atomic_write_text(output_path, pcode, encoding="utf-8", newline="\r\n")
    return output_path


# ------------------------------------------------------------------ listados

def list_installed_schemes(base_dir) -> list:
    installed = load_installed_schemes(_store(base_dir, "installed_schemes.json"))
    result = []
    for name, entry in installed.items():
        pushbyte = entry.get("pushbyte") if isinstance(entry, dict) else None
        old_name = OLD_COLOR_NAMES[pushbyte - 1] if isinstance(pushbyte, int) and 1 <= pushbyte <= len(OLD_COLOR_NAMES) else None
        result.append({"name": name, "pushbyte": pushbyte, "old_name": old_name})
    result.sort(key=lambda e: (e["pushbyte"] is None, e["pushbyte"] or 0))
    return result


def list_installed_team_schemes(base_dir) -> list:
    if HIDE_TEAM_COLORS and not is_dev_mode_unlocked():
        return []
    installed = load_installed_schemes(_store(base_dir, "installed_team_schemes.json"))
    return [
        {"slot": s, "label": TEAM_SLOT_LABELS.get(s, s), "scheme_name": installed[s].get("scheme_name")}
        for s in TEAM_SLOT_ORDER if installed.get(s)
    ]


# ------------------------------------------------------------------ nucleo comun

def _result(success, message, output_path=None, injected=False) -> dict:
    return {"success": success, "message": message, "output_path": output_path, "injected": injected}


def _finish(base_dir, do_inject, ffdec_path, swf_path, class_name, log,
            on_written, on_injected, on_failed, failed_is_success=True) -> dict:
    """Regenera MultiColorSwap.pcode desde lo guardado y (opcional) lo inyecta en el swf."""
    log("--- Identificadores (ColorSwapClass/Vector/Array) ---")
    cls, vec, arr = identifiers.get_identifiers()

    log("--- Armando MultiColorSwap.pcode (colores normales + team colors) ---")
    output_path = write_combined_pcode(base_dir, cls, vec, arr, log)
    log(f"--- Pcode generado en: {output_path} ---")

    if not do_inject:
        return _result(True, on_written(output_path), output_path, False)

    log("--- Inyectando en Brawlhalla (FFDec) ---")
    kwargs = {"log": log}
    if ffdec_path:
        kwargs["ffdec_path"] = ffdec_path
    if swf_path:
        kwargs["swf_path"] = swf_path
    if class_name:
        kwargs["class_name"] = class_name
    try:
        patched = inj.inject_multicolor_swap(output_path, **kwargs)
    except inj.InjectError as e:
        return _result(failed_is_success, on_failed(output_path, e), output_path, False)
    return _result(True, on_injected(patched, output_path), output_path, True)


def _failure(prefix: str, e: Exception) -> dict:
    return _result(False, f"{prefix}: {e}")


def _scheme_colors(xml_text: str) -> list:
    return colors_from_xml_dict(parse_scheme_xml(xml_text))


def _safe_filename(name: str) -> str:
    return re.sub(r'[\\/:*?"<>|]+', "", name).strip() or "ColourScheme"


_MANUAL = "Podes inyectarlo a mano con FFDec."


# ------------------------------------------------------------------ colores normales

def install_scheme_and_inject(xml_text, scheme_name, pushbyte_num, base_dir, log=print, do_inject=True,
                              ffdec_path=None, swf_path=None, class_name=None, **_ignored):
    log = _quiet(log)
    try:
        with LOCK:
            colors = _scheme_colors(xml_text)
            store = _store(base_dir, "installed_schemes.json")
            installed = load_installed_schemes(store)
            installed[_safe_filename(scheme_name)] = {"colors": colors, "pushbyte": int(pushbyte_num)}
            save_installed_schemes(store, installed)
            return _finish(
                base_dir, do_inject, ffdec_path, swf_path, class_name, log,
                lambda out: f'"{scheme_name}" agregado. Pcode generado en {out}.',
                lambda swf, out: f'"{scheme_name}" instalado e inyectado en {swf}.',
                lambda out, e: (f'"{scheme_name}" agregado y pcode generado en {out}, '
                                f"pero la inyeccion automatica fallo: {e} {_MANUAL}"),
            )
    except Exception as e:
        return _failure("Fallo la generacion", e)


def uninstall_scheme(scheme_name, base_dir, log=print, do_inject=True, ffdec_path=None, swf_path=None,
                     class_name=None, **_ignored):
    log = _quiet(log)
    try:
        with LOCK:
            store = _store(base_dir, "installed_schemes.json")
            installed = load_installed_schemes(store)
            if scheme_name not in installed:
                return _result(False, f'"{scheme_name}" no esta instalado.')
            log(f'--- Quitando "{scheme_name}" ---')
            del installed[scheme_name]
            save_installed_schemes(store, installed)
            if do_inject and not installed:
                log('[i] Ya no queda ningun color instalado. Para garantizar que el swf vuelva a estar '
                    'exactamente como el original usa "Resetear todos los colores".')
            return _finish(
                base_dir, do_inject, ffdec_path, swf_path, class_name, log,
                lambda out: f'"{scheme_name}" quitado. Pcode actualizado en {out}.',
                lambda swf, out: f'"{scheme_name}" quitado y reinyectado en {swf}.',
                lambda out, e: (f'"{scheme_name}" quitado y pcode actualizado en {out}, '
                                f"pero la reinyeccion automatica fallo: {e} {_MANUAL}"),
            )
    except Exception as e:
        return _failure("Fallo al quitar el color", e)


# ------------------------------------------------------------------ team colors

def install_team_scheme_and_inject(xml_text, scheme_name, team_slot, base_dir, log=print, do_inject=True,
                                   ffdec_path=None, swf_path=None, class_name=None, **_ignored):
    log = _quiet(log)
    try:
        with LOCK:
            if team_slot not in identifiers.get_team_props():
                return _result(False, f'"{team_slot}" no es un slot de equipo valido.')
            colors = _scheme_colors(xml_text)
            store = _store(base_dir, "installed_team_schemes.json")
            installed = load_installed_schemes(store)
            installed[team_slot] = {"colors": colors, "scheme_name": scheme_name}
            save_installed_schemes(store, installed)
            return _finish(
                base_dir, do_inject, ffdec_path, swf_path, class_name, log,
                lambda out: f'"{scheme_name}" instalado en {team_slot}. Pcode generado en {out}.',
                lambda swf, out: f'"{scheme_name}" instalado en {team_slot} e inyectado en {swf}.',
                lambda out, e: (f'"{scheme_name}" instalado en {team_slot} y pcode generado en {out}, '
                                f"pero la inyeccion automatica fallo: {e} {_MANUAL}"),
            )
    except Exception as e:
        return _failure("Fallo la generacion", e)


def uninstall_team_scheme(team_slot, base_dir, log=print, do_inject=True, ffdec_path=None, swf_path=None,
                          class_name=None, **_ignored):
    log = _quiet(log)
    try:
        with LOCK:
            store = _store(base_dir, "installed_team_schemes.json")
            installed = load_installed_schemes(store)
            if team_slot not in installed:
                return _result(False, f'"{team_slot}" no tiene ningun color instalado.')
            log(f'--- Quitando color de "{team_slot}" ---')
            del installed[team_slot]
            save_installed_schemes(store, installed)
            return _finish(
                base_dir, do_inject, ffdec_path, swf_path, class_name, log,
                lambda out: f'"{team_slot}" vaciado. Pcode actualizado en {out}.',
                lambda swf, out: f'"{team_slot}" vaciado y reinyectado en {swf}.',
                lambda out, e: (f'"{team_slot}" vaciado y pcode actualizado en {out}, '
                                f"pero la reinyeccion automatica fallo: {e} {_MANUAL}"),
            )
    except Exception as e:
        return _failure("Fallo al quitar el color de equipo", e)


# ------------------------------------------------------------------ reset / reinyeccion

def reset_all_schemes(base_dir, ffdec_path=None, swf_path=None, log=print):
    """Restaura el swf desde su .bak y borra lo instalado. No necesita FFDec."""
    try:
        with LOCK:
            log("--- Ubicando el swf y su backup ---")
            swf = Path(swf_path) if swf_path else inj.find_brawlhalla_swf()
            if swf is None:
                return {"success": False, "message": (
                    "No pude encontrar UI_MainMenu.swf automaticamente. "
                    "Indica la ruta de instalacion de Brawlhalla a mano.")}

            backup = swf.with_suffix(swf.suffix + ".bak")
            store = _store(base_dir, "installed_schemes.json")
            installed = load_installed_schemes(store)

            if not backup.exists():
                if not installed:
                    return {"success": True, "message": "No hay ningun color instalado, nada que resetear."}
                return {"success": False, "message": (
                    f"No encontre el backup ({backup.name}). Sin el backup no puedo garantizar "
                    "restaurar el swf original; no se toco nada.")}

            log(f"--- Restaurando {swf.name} desde el backup ---")
            try:
                shutil.copy2(backup, swf)
            except OSError as e:
                return {"success": False, "message": f"No pude restaurar {swf.name}: {e}. ¿Está Brawlhalla abierto?"}

            save_installed_schemes(store, {})
            for rel in (("export", "MultiColorSwap.pcode"), ("installed_team_schemes.json",),
                        ("export", "TeamColorSwap.pcode")):
                Path(base_dir, *rel).unlink(missing_ok=True)

            log("--- Todos los colores fueron reseteados ---")
            return {"success": True, "message": f"Swf restaurado a su version original desde {backup.name}."}
    except Exception as e:
        return {"success": False, "message": f"Fallo el reseteo: {e}"}


def reinject_installed(base_dir, log=print, ffdec_path=None, swf_path=None, class_name=None):
    """Reconstruye el pcode desde lo guardado (con los identificadores actuales) y lo inyecta."""
    log = _quiet(log)
    try:
        with LOCK:
            return _finish(
                base_dir, True, ffdec_path, swf_path, class_name, log,
                lambda out: f"Pcode reconstruido en {out}.",
                lambda swf, out: f"Colores ya guardados reinyectados en {swf}.",
                lambda out, e: (f"Pcode reconstruido en {out}, pero la reinyeccion "
                                f"automatica fallo: {e} {_MANUAL}"),
                failed_is_success=False,
            )
    except Exception as e:
        return _failure("Fallo reconstruyendo/reinyectando los colores guardados", e)
