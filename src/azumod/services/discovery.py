"""Descubre los identificadores ofuscados de BrawlhallaAir.swf decompilandolo con FFDec.

Es lo mas lento de la app (1-3 min). Mejoras:
  * Si BrawlhallaAir.swf no cambio desde la ultima extraccion exitosa (mismo tamano y fecha),
    se reutilizan los identificadores guardados y NO se decompila de nuevo.
  * La busqueda de la clase objetivo lee cada .as en streaming y descarta al instante los que
    tienen mas de 4 imports (antes leia y partia en lineas cada archivo completo).
  * Errores como excepciones (antes: sys.exit() desde una libreria, que mataba el hilo de pywebview).
"""
from __future__ import annotations

import os
import re
import sys
import tempfile
from pathlib import Path
from typing import NamedTuple

from azumod import paths
from azumod.fsutil import read_json, write_json
from azumod.logutil import log as _app_log
from azumod.services import identifiers
from azumod.services import installer as inj
from azumod.services import prereqs
from azumod.services.pcode import TEAM_SLOT_ORDER

AIR_SWF_NAME = "BrawlhallaAir.swf"
FFDEC_EXPORT_TIMEOUT = 1500

REQUIRED_IMPORTS = [
    "import haxe.IMap;",
    "import haxe.ds.EnumValueMap;",
    "import haxe.ds.IntMap;",
    "import haxe.ds.StringMap;",
]

FIELD_PATTERN = re.compile(
    r'public\s+(?P<static>static\s+)?var\s+(?P<name>[^\s:]+)\s*:\s*(?P<type>[^;=]+?)\s*[;=]'
)
CLASS_PATTERN = re.compile(r'class\s+(?P<name>[^\s{]+)')
_TEAM_FIELD_RE_TEMPLATE = (
    r'\u00a7[^\u00a7]+\u00a7\.\u00a7(?P<field>[^\u00a7]+)\u00a7\s*=\s*'
    r'"{name}"\s+in\s+StringMap\.reserved'
)


class DiscoveryError(Exception):
    pass


class Identifiers(NamedTuple):
    cls: str
    vec: str
    arr: str
    team: dict
    changed: bool
    from_cache: bool


def default_air_swf() -> str:
    game_dir = inj.find_brawlhalla_dir()
    if game_dir is not None:
        candidate = game_dir / AIR_SWF_NAME
        if candidate.exists():
            return str(candidate)
    if paths.IS_WIN:
        return r"C:/Program Files (x86)/Steam/steamapps/common/Brawlhalla/" + AIR_SWF_NAME
    return str(Path.home() / ".local" / "share" / "Steam" / "steamapps" / "common" / "Brawlhalla" / AIR_SWF_NAME)


# ------------------------------------------------------------------ decompilacion

def export_scripts(swf_path: str, export_dir: str, log=_app_log) -> None:
    if not prereqs.find_java() and not prereqs.ensure_java(log):
        raise DiscoveryError("No se encontro 'java'. Instala un JDK (en Bazzite: dentro de tu distrobox, "
                             "o brew install openjdk) y vuelve a intentar.")
    if not prereqs.ensure_ffdec(log):
        raise DiscoveryError("No se pudo conseguir FFDec (ver update.log).")
    ffdec = prereqs.find_ffdec_jar() or inj.find_ffdec(None)
    log(f"Decompilando '{swf_path}' (puede tardar 1-3 minutos en un archivo grande)...")
    result = inj.run_ffdec(ffdec, [
        "-onerror", "ignore", "-exportFileTimeout", "15", "-exportTimeout", "1100",
        "-export", "script", export_dir, swf_path,
    ], timeout=FFDEC_EXPORT_TIMEOUT)
    if result.returncode != 0:
        tail = "\n".join((result.stdout + "\n" + result.stderr).strip().splitlines()[-8:])
        raise DiscoveryError(f"la decompilacion fallo (codigo {result.returncode}). {tail}")


def _iter_as_files(root: str):
    for dirpath, _dirs, files in os.walk(root):
        for name in files:
            if name.endswith(".as"):
                yield os.path.join(dirpath, name)


def _has_required_imports(path: str) -> bool:
    imports = []
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                s = line.strip()
                if s.startswith("import "):
                    imports.append(s)
                    if len(imports) > 4:
                        return False          # los candidatos tienen EXACTAMENTE 4
    except OSError:
        return False
    return len(imports) == 4 and all(imp in imports for imp in REQUIRED_IMPORTS)


def find_target_as_file(export_dir: str, log=_app_log):
    matches = [p for p in _iter_as_files(export_dir) if _has_required_imports(p)]
    if not matches:
        return None
    if len(matches) > 1:
        log(f"ATENCION: se encontraron {len(matches)} clases candidatas (antes solo habia 1). "
            "Usando la mas pequena por defecto:")
        for m in matches:
            log(f"   - {m} ({os.path.getsize(m)} bytes)")
        matches.sort(key=os.path.getsize)
    best = matches[0]
    log(f"Clase encontrada: {os.path.basename(best)}")
    return best


# ------------------------------------------------------------------ extraccion de nombres

def strip_marker(name: str) -> str:
    return name.replace("\u00a7", "")


def extract_class_body(text: str, start_idx: int):
    m = CLASS_PATTERN.match(text, start_idx)
    if not m:
        return None, None
    name = m.group("name")
    brace_start = text.find("{", m.end())
    if brace_start == -1:
        return name, None
    depth = 0
    for i in range(brace_start, len(text)):
        c = text[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return name, text[brace_start + 1: i]
    return name, None


def find_all_classes(text: str):
    classes = []
    for m in re.finditer(r'\bclass\s+[^\s{]+', text):
        name, body = extract_class_body(text, m.start())
        if body is not None:
            classes.append((name, body))
    return classes


def extract_fields(class_body: str):
    return [{"name": m.group("name"), "type": m.group("type").strip(), "is_static": bool(m.group("static"))}
            for m in FIELD_PATTERN.finditer(class_body)]


def find_values(dump_text: str, log=_app_log):
    if "NO_COLOR_SCHEME" not in dump_text:
        log("find_values: ninguna clase contiene NO_COLOR_SCHEME")
        return None
    target = next(((n, b) for n, b in find_all_classes(dump_text) if "NO_COLOR_SCHEME" in b), None)
    if not target:
        log("find_values: ninguna clase contiene NO_COLOR_SCHEME")
        return None
    class_name, body = target
    fields = extract_fields(body)
    vectors = [f for f in fields if f["is_static"] and f["type"].startswith("Vector.<")]
    arrays = [f for f in fields if not f["is_static"] and f["type"] == "Array"]
    log(f"find_values: {len(fields)} campos, {len(vectors)} vectores static, {len(arrays)} arrays")
    if not vectors or not arrays:
        log(f"find_values: faltan campos (vector={vectors[-1]['name'] if vectors else None}, "
            f"array={arrays[-1]['name'] if arrays else None})")
        return None
    return {
        "class_name": strip_marker(class_name),
        "vector_name": strip_marker(vectors[-1]["name"]),
        "array_name": strip_marker(arrays[-1]["name"]),
    }


def find_team_values(dump_text: str, log=_app_log):
    result = {}
    for name in TEAM_SLOT_ORDER:
        m = re.search(_TEAM_FIELD_RE_TEMPLATE.format(name=re.escape(name)), dump_text)
        if not m:
            log(f"find_team_values: no encontre {name}")
            return None
        result[name] = strip_marker(m.group("field"))
    return result


def _extract_from_swf(air_swf: str, log):
    with tempfile.TemporaryDirectory() as workdir:
        export_dir = os.path.join(workdir, "decompiled")
        os.makedirs(export_dir)
        export_scripts(air_swf, export_dir, log)

        best = find_target_as_file(export_dir, log)
        if best is None:
            raise DiscoveryError("No se encontro ninguna clase con exactamente esos 4 imports. "
                                 "Puede que el juego haya cambiado la estructura interna.")
        with open(best, "r", encoding="utf-8", errors="ignore") as f:
            dump_text = f.read()

    values = find_values(dump_text, log)
    if not values:
        raise DiscoveryError('no se encontro la clase con "NO_COLOR_SCHEME" (o sus campos) '
                             f"en {os.path.basename(best)}")
    team = find_team_values(dump_text, log)
    if not team:
        raise DiscoveryError("no se encontraron los 16 identificadores de team colors en "
                             f"{os.path.basename(best)} (el juego pudo haber cambiado esa estructura).")
    return values["class_name"], values["vector_name"], values["array_name"], team


# ------------------------------------------------------------------ API publica

def _fingerprint_file() -> Path:
    return paths.data_root() / "air_fingerprint.json"


def _fingerprint(air_swf: str) -> dict:
    st = os.stat(air_swf)
    return {"path": os.path.abspath(air_swf), "size": st.st_size, "mtime_ns": st.st_mtime_ns}


def _cached(air_swf: str):
    if read_json(_fingerprint_file(), None) != _fingerprint(air_swf) or not identifiers.user_file_exists():
        return None
    d = identifiers.load()
    team = d.get("team") or {}
    if all(d.get(k) for k in ("class", "vector", "array")) and all(n in team for n in TEAM_SLOT_ORDER):
        return Identifiers(d["class"], d["vector"], d["array"], dict(team), False, True)
    return None


def refresh_identifiers(air_swf: str | None = None, force: bool = False, log=_app_log) -> Identifiers:
    """Identificadores actuales de BrawlhallaAir.swf (guardados en identifiers.json del usuario)."""
    air_swf = air_swf or default_air_swf()
    if not os.path.isfile(air_swf):
        raise DiscoveryError(f"No se encontro BrawlhallaAir.swf en '{air_swf}'.")

    if not force:
        hit = _cached(air_swf)
        if hit:
            log("BrawlhallaAir.swf no cambio desde la ultima vez: se reutilizan los identificadores guardados.")
            return hit

    cls, vec, arr, team = _extract_from_swf(air_swf, log)
    changed = identifiers.save(cls, vec, arr, team)
    write_json(_fingerprint_file(), _fingerprint(air_swf))
    return Identifiers(cls, vec, arr, team, changed, False)
