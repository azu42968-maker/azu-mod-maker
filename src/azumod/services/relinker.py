"""Actualiza los identificadores ("Update Color Values") y relinkea los colores ya instalados."""
from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from azumod import paths
from azumod.fsutil import read_json
from azumod.logutil import log as _app_log, logfile
from azumod.services import discovery, profiles, schemes
from azumod.services import installer as inj
from azumod.services.pcode import TEAM_SLOT_ORDER

_FINGERPRINT_MARKERS = ('"hasDefinition"', '"getDefinition"')
_METHOD_BLOCK_RE = re.compile(r"method\b.*?end\s*;\s*method", re.DOTALL)

_TEAM_BLOCK_RE = re.compile(
    r'getlocal 5\s*\n'
    r'\s*getproperty QName\(PackageNamespace\("","4"\),"(?P<prop>[^"]*)"\)\s*\n'
    r'\s*coerce QName\(PackageNamespace\("","4"\),"(?P<cls>[^"]*)"\)\s*\n'
    r'\s*setlocal 13'
)


# ------------------------------------------------------------------ pcode ya inyectado

def export_class_pcode(ffdec_path, swf_path, class_name, out_dir) -> str:
    inj.run_ffdec(ffdec_path, ["-format", "script:pcode", "-selectclass", class_name,
                               "-export", "script", str(out_dir), str(swf_path)])
    candidates = list(Path(out_dir).rglob(f"{class_name}.*")) or [
        f for f in Path(out_dir).rglob("*") if f.is_file() and f.stem == class_name]
    if not candidates:
        raise inj.InjectError(
            f"FFDec no genero ningun archivo exportado para la clase {class_name} "
            "(revisa que -format script:pcode sea soportado por tu version de FFDec).")
    return candidates[0].read_text(encoding="utf-8", errors="replace")


def find_injected_method_block(class_pcode_text: str):
    for match in _METHOD_BLOCK_RE.finditer(class_pcode_text):
        block = match.group(0)
        if all(marker in block for marker in _FINGERPRINT_MARKERS):
            return block
    raise inj.InjectError(
        "No se encontro ningun metodo con el patron de AzuMod dentro de la clase "
        f"({inj.CLASS_NAME}). O el swf no tiene nada inyectado todavia, o el "
        "juego cambio la estructura del constructor.")


def _load_team_slot_order(base_dir) -> list:
    installed = read_json(Path(base_dir) / "installed_team_schemes.json", None)
    if not isinstance(installed, dict):
        return []
    return [s for s in TEAM_SLOT_ORDER if s in installed]


def relink_identifiers(method_block, new_cls, new_vec, new_arr, new_team=None, team_slot_order=None,
                       log=_app_log):
    """Cambia los nombres ofuscados viejos por los nuevos dentro del metodo inyectado."""
    text = method_block
    total = 0

    text, n = re.subn(r'(pushstring\s+")([^"]*)(")', lambda m: m.group(1) + new_cls + m.group(3), text, count=1)
    if n == 0:
        raise inj.InjectError("No se encontro el 'pushstring' de ColorSwapClass en el header (patron inesperado).")
    log(f"  - ColorSwapClass (header pushstring): {n} reemplazo")
    total += n

    text, n = re.subn(
        r'(getlocal 5\s*\n\s*getproperty QName\(PackageNamespace\("","4"\),")([^"]*)("\)\s*\n\s*setlocal 7)',
        lambda m: m.group(1) + new_vec + m.group(3), text, count=1)
    if n:
        log(f"  - ColorSwapVector (header getproperty): {n} reemplazo")
        total += n

    text, n = re.subn(
        r'(getproperty MultinameL\(\[PackageNamespace\("","3"\)\]\)\s*\n\s*'
        r'coerce QName\(PackageNamespace\("","4"\),")([^"]*)("\)\s*\n\s*setlocal 13)',
        lambda m: m.group(1) + new_cls + m.group(3), text)
    if n:
        log(f"  - ColorSwapClass (por bloque de color normal): {n} reemplazo(s)")
        total += n

    text, n = re.subn(
        r'(coerce QName\(PackageNamespace\("","4"\),"Array"\)\s*\n\s*'
        r'initproperty QName\(PackageNamespace\("","4"\),")([^"]*)("\))',
        lambda m: m.group(1) + new_arr + m.group(3), text)
    if n:
        log(f"  - ColorSwapArray (por bloque de color): {n} reemplazo(s)")
        total += n

    matches = list(_TEAM_BLOCK_RE.finditer(text))
    if matches:
        if not team_slot_order:
            raise inj.InjectError(
                f"El metodo tiene {len(matches)} bloque(s) de team color instalado(s) en el swf, "
                "pero no encontre installed_team_schemes.json (o esta vacio) para saber a que slot "
                "corresponde cada uno. Sin eso no puedo relinkearlos de forma segura -- podria terminar "
                "escribiendole el color equivocado a un slot. Revisa que base_dir apunte a la carpeta "
                "correcta (la misma que usa el launcher, con installed_team_schemes.json adentro).")
        if len(matches) != len(team_slot_order):
            raise inj.InjectError(
                f"El metodo tiene {len(matches)} bloque(s) de team color en el swf, pero "
                f"installed_team_schemes.json dice que deberian ser {len(team_slot_order)} "
                f"({', '.join(team_slot_order)}). No relinkeo nada de team colors para no arriesgarme a "
                "mezclar los slots; revisa que ambos esten sincronizados (o corre 'Resetear todos los "
                "colores' y volve a instalarlos).")
        for i in range(len(matches) - 1, -1, -1):          # de atras hacia adelante: los indices no se corren
            m, slot = matches[i], team_slot_order[i]
            if not new_team or slot not in new_team:
                raise inj.InjectError(
                    f'Hay un bloque de team color instalado ("{slot}") pero no tengo un identificador '
                    "nuevo para el (revisa que find_team_values() haya devuelto ese slot).")
            new_prop, old_prop, old_cls = new_team[slot], m.group("prop"), m.group("cls")
            block = m.group(0).replace(f'"{old_prop}"', f'"{new_prop}"', 1).replace(f'"{old_cls}"', f'"{new_cls}"', 1)
            text = text[:m.start()] + block + text[m.end():]
            log(f'  - team color "{slot}" (bloque #{i + 1}): "{old_prop}" -> "{new_prop}"')
        total += len(matches)

    if total == 0:
        raise inj.InjectError("No se encontro ningun bloque de color (ni normal ni de team color) dentro "
                              "del metodo inyectado. El patron pudo haber cambiado.")
    return text, total


def relink_swf(ids: discovery.Identifiers, swf: Path, ffdec_path, class_name, base_dir, log=_app_log) -> int:
    """Exporta el metodo inyectado de `swf`, le cambia los identificadores y lo reinyecta."""
    team_slot_order = _load_team_slot_order(base_dir)
    if team_slot_order:
        log(f"Team colors instalados (orden): {', '.join(team_slot_order)}")

    log(f"\n--- Exportando el pcode ya inyectado desde {swf.name} ---")
    with tempfile.TemporaryDirectory() as tmp:
        class_pcode = export_class_pcode(ffdec_path, swf, class_name, tmp)
        try:
            block = find_injected_method_block(class_pcode)
        except inj.InjectError:
            debug = paths.data_dir() / "debug_class_pcode.txt"      # solo cuando hace falta diagnosticar
            try:
                debug.write_text(class_pcode, encoding="utf-8")
                log(f"(debug) pcode exportado guardado en: {debug}")
            except OSError:
                pass
            raise

        log("\n--- Reemplazando identificadores viejos por los nuevos ---")
        edited, n_total = relink_identifiers(block, ids.cls, ids.vec, ids.arr,
                                             new_team=ids.team, team_slot_order=team_slot_order, log=log)
        pcode_file = Path(tmp) / "relinked_method.pcode"
        pcode_file.write_text(edited, encoding="utf-8", newline="\r\n")

        log(f"\n--- Reinyectando ({n_total} identificador(es) actualizados) ---")
        inj.inject_multicolor_swap(pcode_path=pcode_file, ffdec_path=ffdec_path, swf_path=swf,
                                   class_name=class_name, log=log)
    return n_total


# ------------------------------------------------------------------ "Update Color Values"

def _fail(message: str) -> dict:
    return {"success": False, "message": message}


def _refresh(air_swf, log):
    log("--- Identificadores nuevos (BrawlhallaAir.swf actualizado) ---")
    ids = discovery.refresh_identifiers(air_swf, log=log)
    log(f'Nuevos identificadores -> Class="{ids.cls}" Vector="{ids.vec}" Array="{ids.arr}"')
    log(f"Nuevos identificadores de team colors -> {ids.team}")
    log("Identificadores guardados." if ids.changed else "Identificadores ya al dia.")
    return ids


def update_color_values(brawlhalla_air_swf_path=None, mainmenu_swf_path=None, ffdec_path=None,
                        class_name=None, base_dir=None, log=_app_log) -> dict:
    """Perfil normal: actualiza identificadores y relinkea el UI_MainMenu.swf ya parcheado."""
    class_name = class_name or inj.CLASS_NAME
    base_dir = base_dir or str(paths.data_dir())
    air = brawlhalla_air_swf_path or discovery.default_air_swf()
    try:
        ids = _refresh(air, log)
    except discovery.DiscoveryError as e:
        return _fail(f"No se pudieron extraer los identificadores nuevos desde BrawlhallaAir.swf: {e} "
                     f"Log: {logfile()}")
    except Exception as e:
        return _fail(f"Fallo actualizando identificadores: {e}. Log: {logfile()}")

    try:
        ffdec = inj.find_ffdec(ffdec_path)
    except inj.InjectError as e:
        return _fail(f"Los identificadores se actualizaron, pero no pude relinkear el swf: {e}")

    swf = Path(mainmenu_swf_path) if mainmenu_swf_path else inj.find_brawlhalla_swf()
    if swf is None or not swf.exists():
        return _fail("Los identificadores se actualizaron, pero no encontré UI_MainMenu.swf "
                     "para relinkearlo. Indica la ruta a mano.")

    try:
        with schemes.LOCK:
            n_total = relink_swf(ids, swf, ffdec, class_name, base_dir, log)
    except inj.InjectError as e:
        return _fail(f"Los identificadores se actualizaron, pero falló el relink del swf: {e}")
    except Exception as e:
        _app_log(f"Fallo el relink: {e!r}")
        return _fail(f"Los identificadores se actualizaron, pero falló el relink del swf: {e}")

    return {"success": True, "message": (
        f"Listo: los identificadores y {swf.name} quedaron al día "
        f"({n_total} actualizados en el swf). Los colores ya instalados no se tocaron.")}


def update_color_values_gamebanana(brawlhalla_air_swf_path=None, ffdec_path=None, swf_path=None,
                                   log=_app_log) -> dict:
    """Perfil GameBanana: actualiza identificadores, regenera el swf aislado y reinyecta lo guardado."""
    log("--- GameBanana: identificadores nuevos (BrawlhallaAir.swf) ---")
    try:
        _refresh(brawlhalla_air_swf_path, log)
    except discovery.DiscoveryError as e:
        return _fail(f"No se pudieron extraer los identificadores nuevos desde BrawlhallaAir.swf: {e} "
                     f"Revisa el log en: {logfile()}")
    except Exception as e:
        return _fail(f"Fallo actualizando identificadores: {e}. Log: {logfile()}")

    log("--- GameBanana: regenerando el swf aislado desde el juego real ---")
    try:
        fresh = profiles.regenerate_gamebanana_swf(swf_path)
    except Exception as e:
        return _fail("Identificadores actualizados, pero no pude regenerar el swf de GameBanana: " + str(e))

    log("--- GameBanana: reinyectando los colores ya guardados ---")
    result = schemes.reinject_installed(base_dir=str(profiles.gamebanana_dir()), log=log,
                                        ffdec_path=ffdec_path, swf_path=str(fresh))
    if result.get("success"):
        result["message"] = ("Identificadores actualizados y build de GameBanana regenerado desde cero. "
                             + result["message"])
    else:
        result["message"] = ("Identificadores actualizados y swf de GameBanana regenerado, pero fallo la "
                             "reinyeccion de los colores guardados: " + result["message"])
    return result
