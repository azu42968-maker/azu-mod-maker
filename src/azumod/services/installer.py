"""Inyeccion del pcode en el swf de Brawlhalla con FFDec + busqueda del juego y de FFDec."""
from __future__ import annotations

import glob
import os
import re
import shutil
import string
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from azumod import paths
from azumod.logutil import log as _app_log
from azumod.services import prereqs

IS_WIN = paths.IS_WIN
SWF_NAME = "UI_MainMenu.swf"
CLASS_NAME = "a_BattlePassSplashArtButton"
FFDEC_TIMEOUT = 15 * 60

_CREATE_NO_WINDOW = 0x08000000


class InjectError(Exception):
    pass


# ------------------------------------------------------------------ FFDec

def _ffdec_candidates() -> list[str]:
    root = paths.project_root()
    data = paths.data_root()
    if IS_WIN:
        cands = [
            r"C:\Program Files (x86)\FFDec\ffdec.bat",
            r"C:\Program Files\FFDec\ffdec.bat",
            r"C:\FFDec\ffdec.bat",
            str(data / "prerequisites" / "ffdec" / "ffdec.bat"),
        ]
        if root:
            cands += [str(root / "ffdec" / "ffdec.bat"), str(root / "tools" / "ffdec" / "ffdec.bat")]
        return cands
    home = Path.home()
    cands = [str(data / "prerequisites" / "ffdec" / "ffdec.sh")]
    if root:
        cands += [str(root / "ffdec" / "ffdec.sh"), str(root / "tools" / "ffdec" / "ffdec.sh")]
    cands += [
        str(home / "ffdec" / "ffdec.sh"),
        str(home / ".local" / "share" / "ffdec" / "ffdec.sh"),
        "/opt/ffdec/ffdec.sh",
        "/usr/share/ffdec/ffdec.sh",
        "/usr/local/bin/ffdec",
        "/usr/bin/ffdec",
    ]
    return cands


def _all_drive_letters() -> list[str]:
    if not IS_WIN:
        return []
    return [c for c in string.ascii_uppercase if Path(f"{c}:\\").exists()]


_ffdec_cache: str | None = None


def _search_ffdec() -> str | None:
    for name in ("ffdec.bat", "ffdec-cli.exe", "ffdec", "ffdec.sh"):
        found = shutil.which(name)
        if found:
            return found
    for candidate in _ffdec_candidates():
        if Path(candidate).exists():
            return candidate
    for letter in _all_drive_letters():
        try:
            for entry in Path(f"{letter}:\\").iterdir():
                if entry.is_dir() and entry.name.lower().startswith("ffdec"):
                    for exe_name in ("ffdec.bat", "ffdec.exe"):
                        exe = entry / exe_name
                        if exe.exists():
                            return str(exe)
        except OSError:
            continue
    return None


def find_ffdec(explicit: str | None = None) -> str:
    """Ruta del lanzador de FFDec. Si no esta instalado intenta bajarlo (una sola vez)."""
    global _ffdec_cache
    if explicit:
        if Path(explicit).exists():
            return str(explicit)
        raise InjectError(f"No se encontró FFDec en la ruta indicada: {explicit}")

    if _ffdec_cache and os.path.exists(_ffdec_cache):
        return _ffdec_cache

    found = _search_ffdec()
    if not found and prereqs.ensure_ffdec():
        found = _search_ffdec()
    if found:
        _ffdec_cache = found
        return found

    raise InjectError(
        "No pude encontrar FFDec automáticamente (en Linux se busca ffdec.sh / ffdec en el PATH, "
        "en la carpeta prerequisites y en ~/ffdec). Instálalo o pasa la ruta "
        "manualmente (ffdec_path)."
    )


def _ffdec_env() -> dict:
    """En un exe de PyInstaller java hereda un LD_LIBRARY_PATH con las libs del bundle y puede crashear."""
    env = os.environ.copy()
    if paths.FROZEN:
        for var in ("LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH"):
            orig = env.get(var + "_ORIG")
            if orig is not None:
                env[var] = orig
            else:
                env.pop(var, None)
    return env


def run_ffdec(ffdec_path: str, args: list[str], timeout: int = FFDEC_TIMEOUT) -> subprocess.CompletedProcess:
    prereqs.find_java() or prereqs.ensure_java()          # deja java en el PATH
    low = ffdec_path.lower()
    if low.endswith(".jar"):
        cmd = [prereqs.find_java() or "java", "-jar", ffdec_path] + args
    elif not IS_WIN and low.endswith(".sh") and not os.access(ffdec_path, os.X_OK):
        cmd = ["bash", ffdec_path] + args
    else:
        cmd = [ffdec_path] + args
    kwargs = {}
    if IS_WIN:
        kwargs["creationflags"] = _CREATE_NO_WINDOW        # sin ventanas de consola parpadeando
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
            stdin=subprocess.DEVNULL, env=_ffdec_env(), timeout=timeout, **kwargs,
        )
    except subprocess.TimeoutExpired as e:
        raise InjectError(f"FFDec tardó más de {timeout // 60} minutos y se canceló.") from e
    except OSError as e:
        raise InjectError(f"No pude ejecutar FFDec ({ffdec_path}): {e}") from e
    if result.returncode != 0:
        tail = "\n".join((result.stdout + "\n" + result.stderr).strip().splitlines()[-15:])
        _app_log(f"[ffdec] código {result.returncode} al ejecutar {os.path.basename(ffdec_path)} "
                 f"{' '.join(args[:3])} ...\n{tail}")
    return result


# ------------------------------------------------------------------ method body index

def _find_as_file(tmp_dir: Path, class_name: str):
    for f in tmp_dir.rglob("*.as"):
        if f.stem == class_name:
            return f
    return None


def get_method_body_index(ffdec_path: str, swf_path: Path, class_name: str) -> int:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        base = ["-config", "showMethodBodyId=true"]
        r1 = run_ffdec(
            ffdec_path,
            base + ["-selectclass", class_name, "-export", "script", str(tmp_dir), str(swf_path)],
        )
        as_file = _find_as_file(tmp_dir, class_name)

        r2 = None
        if as_file is None:
            _app_log("[*] -selectclass no exporto nada, reintentando con export completo...")
            full_dir = tmp_dir / "full"
            full_dir.mkdir()
            r2 = run_ffdec(
                ffdec_path,
                base + ["-onerror", "ignore", "-export", "script", str(full_dir), str(swf_path)],
            )
            as_file = _find_as_file(full_dir, class_name)

        if as_file is None:
            last = r2 or r1
            all_as = list(tmp_dir.rglob("*.as"))
            similar = sorted({f.stem for f in all_as
                              if "battlepass" in f.stem.lower() or "splashart" in f.stem.lower()})[:10]
            out = (last.stdout or "") + "\n" + (last.stderr or "")
            tail = "\n".join([ln for ln in out.splitlines() if ln.strip()][-6:])
            raise InjectError(
                f"No se encontró el .as exportado para la clase {class_name} "
                f"(SWF: {swf_path}, scripts exportados: {len(all_as)}, "
                f"código FFDec: {last.returncode}). "
                + (f"Clases parecidas: {', '.join(similar)}. " if similar else
                   "No hay ninguna clase parecida: el juego pudo haber renombrado/quitado la clase "
                   "(actualizá con 'Update Color Values'). ")
                + (f"Salida de FFDec: {tail}" if tail else
                   "FFDec no imprimió nada (¿Java instalado / SWF válido?).")
            )

        content = as_file.read_text(encoding="utf-8", errors="replace")
        signature = f"public function {class_name}("
        idx = content.find(signature)
        if idx == -1:
            raise InjectError(f"No se encontró el constructor '{signature}' en el .as exportado.")

        match = re.search(r"method body index:\s*(\d+)", content[idx: idx + 400])
        if not match:
            raise InjectError("No se encontró el comentario 'method body index' cerca del constructor.")
        return int(match.group(1))


def replace_method_body(ffdec_path, swf_in, swf_out, class_name, pcode_file, method_body_index) -> None:
    result = run_ffdec(
        ffdec_path,
        ["-replace", str(swf_in), str(swf_out), class_name, str(pcode_file), str(method_body_index)],
    )
    if result.returncode != 0:
        raise InjectError("FFDec devolvió un error al reemplazar el pcode.")


# ------------------------------------------------------------------ busqueda de Brawlhalla

def _steam_roots_linux() -> list[Path]:
    home = Path.home()
    roots = [
        home / ".local" / "share" / "Steam",
        home / ".steam" / "steam",
        home / ".steam" / "root",
        home / ".var" / "app" / "com.valvesoftware.Steam" / ".local" / "share" / "Steam",
        home / "snap" / "steam" / "common" / ".local" / "share" / "Steam",
    ]
    seen, out = set(), []
    for r in roots:
        try:
            key = r.resolve()
        except OSError:
            key = r
        if key not in seen and r.exists():
            seen.add(key)
            out.append(r)
    return out


def _mounted_drive_roots() -> list[Path]:
    """Discos montados en Linux (Bazzite/Fedora: /run/media/<user>/*, /var/mnt/*, /mnt/*)."""
    user = os.getenv("USER") or Path.home().name
    out = []
    for pat in (f"/run/media/{user}/*", f"/media/{user}/*", "/var/mnt/*", "/mnt/*"):
        out += [Path(p) for p in glob.glob(pat) if os.path.isdir(p)]
    return out


def _steam_library_paths() -> list[Path]:
    if IS_WIN:
        vdfs = [
            Path(r"C:\Program Files (x86)\Steam\steamapps\libraryfolders.vdf"),
            Path(r"C:\Program Files\Steam\steamapps\libraryfolders.vdf"),
        ]
    else:
        vdfs = [r / "steamapps" / "libraryfolders.vdf" for r in _steam_roots_linux()]
    found = []
    for vdf in vdfs:
        try:
            text = vdf.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        found += [Path(m.group(1).replace("\\\\", "\\")) for m in re.finditer(r'"path"\s*"([^"]+)"', text)]
    return found


_auto_dir: Path | None = None
_auto_lock = threading.Lock()


def _scan_brawlhalla_dir() -> Path | None:
    if IS_WIN:
        candidates = [
            Path(r"C:\Program Files (x86)\Steam\steamapps\common\Brawlhalla"),
            Path(r"C:\Program Files\Steam\steamapps\common\Brawlhalla"),
            Path(r"C:\Program Files\Epic Games\Brawlhalla"),
            Path(r"C:\Program Files (x86)\Epic Games\Brawlhalla"),
        ]
    else:
        candidates = [r / "steamapps" / "common" / "Brawlhalla" for r in _steam_roots_linux()]
    for c in candidates:
        if c.exists():
            return c
    for lib in _steam_library_paths():
        c = lib / "steamapps" / "common" / "Brawlhalla"
        if c.exists():
            return c
    if not IS_WIN:
        subs = ("SteamLibrary/steamapps/common/Brawlhalla", "steamapps/common/Brawlhalla",
                "Steam/steamapps/common/Brawlhalla", "Games/Brawlhalla")
        for drive in _mounted_drive_roots():
            for sub in subs:
                if (drive / sub).exists():
                    return drive / sub
    for letter in _all_drive_letters():
        for sub in (r"SteamLibrary\steamapps\common\Brawlhalla", r"Steam\steamapps\common\Brawlhalla",
                    r"Epic Games\Brawlhalla"):
            c = Path(f"{letter}:\\{sub}")
            if c.exists():
                return c
    return None


def find_brawlhalla_dir() -> Path | None:
    """Carpeta guardada por el usuario o autodetectada (el escaneo de discos se cachea)."""
    global _auto_dir
    try:
        from azumod import config
        saved = config.get_saved_brawlhalla_path()
        if saved is not None:
            return saved
    except Exception:
        pass
    with _auto_lock:
        if _auto_dir is None or not _auto_dir.exists():
            _auto_dir = _scan_brawlhalla_dir()
        return _auto_dir


def find_brawlhalla_swf() -> Path | None:
    game_dir = find_brawlhalla_dir()
    if game_dir is None:
        return None
    swf = game_dir / SWF_NAME
    return swf if swf.exists() else None


# ------------------------------------------------------------------ inyeccion

def _ensure_backup(swf: Path, log) -> None:
    backup = swf.with_suffix(swf.suffix + ".bak")
    if backup.exists():
        log(f"[*] Backup ya existía, no se sobrescribe: {backup}")
        return
    tmp = backup.with_name(backup.name + ".part")       # copia atomica: nunca un .bak a medias
    shutil.copy2(swf, tmp)
    os.replace(tmp, backup)
    log(f"[*] Backup creado: {backup}")


def inject_multicolor_swap(pcode_path, ffdec_path=None, swf_path=None, class_name=CLASS_NAME,
                           make_backup=True, log=_app_log) -> str:
    pcode_path = Path(pcode_path)
    if not pcode_path.exists():
        raise InjectError(f"No se encontró el pcode a inyectar: {pcode_path}")

    ffdec = find_ffdec(ffdec_path)

    swf = Path(swf_path) if swf_path else find_brawlhalla_swf()
    if swf is None:
        raise InjectError("No pude encontrar UI_MainMenu.swf automaticamente (Steam/Epic). "
                          "Indica la ruta de instalacion de Brawlhalla a mano.")
    if not swf.exists():
        raise InjectError(f"No se encontró el SWF: {swf}")

    log(f"[*] SWF objetivo:   {swf}")
    log(f"[*] pcode fuente:   {pcode_path}")
    log(f"[*] Clase objetivo: {class_name}")

    log("[*] Detectando method body index del constructor...")
    body_index = get_method_body_index(ffdec, swf, class_name)
    log(f"[*] method body index encontrado: {body_index}")

    if make_backup:
        try:
            _ensure_backup(swf, log)
        except OSError as e:
            raise InjectError(f"No pude crear el backup de {swf.name}: {e}") from e

    tmp_out = swf.with_name(swf.stem + "_tmp_patched.swf")
    try:
        tmp_out.unlink(missing_ok=True)
        log("[*] Reemplazando pcode del constructor...")
        replace_method_body(ffdec, swf, tmp_out, class_name, pcode_path, body_index)
        if not tmp_out.exists():
            raise InjectError("FFDec no generó el archivo de salida. Revisa el log de arriba.")
        try:
            os.replace(tmp_out, swf)
        except OSError as e:
            raise InjectError(f"No pude escribir {swf.name}: {e}. ¿Está Brawlhalla abierto?") from e
    finally:
        try:
            tmp_out.unlink(missing_ok=True)
        except OSError:
            pass

    log(f"[OK] SWF parcheado guardado en: {swf}")
    return str(swf)
