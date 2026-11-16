"""Java y FFDec: deteccion y descarga (una sola vez), con un unico codigo para toda la app.

Antes vivia duplicado en main.py y updater.py. Ahora:
  * find_java() / find_ffdec_jar()      -> busca sin descargar (con cache)
  * ensure_java() / ensure_ffdec()      -> busca y, si falta, descarga a <datos>/prerequisites
  * ensure_all()                        -> ambos (se llama en un hilo, DESPUES de abrir la ventana)

Todo es thread-safe: si la app esta descargando en segundo plano y el usuario pulsa
"instalar", la operacion espera a que termine en vez de bajar todo dos veces.
"""
from __future__ import annotations

import os
import platform
import shutil
import stat
import tarfile
import tempfile
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

from azumod import paths
from azumod.logutil import log as _default_log

FFDEC_VERSION_TAG = "version25.0.0"
FFDEC_ZIP_NAME = "ffdec_25.0.0.zip"
FFDEC_URL = (
    "https://github.com/jindrapetrik/jpexs-decompiler/releases/download/"
    f"{FFDEC_VERSION_TAG}/{FFDEC_ZIP_NAME}"
)
JAVA_EXE = "java.exe" if paths.IS_WIN else "java"
DOWNLOAD_TIMEOUT = 60
MAX_DOWNLOAD_BYTES = 400 * 1024 * 1024

_lock = threading.RLock()
_java_cache: str | None = None
_jar_cache: str | None = None


class PrereqError(Exception):
    pass


# ------------------------------------------------------------------ utilidades

def prereqs_dir() -> Path:
    return paths.data_dir("prerequisites")


def _make_executable(path) -> None:
    try:
        mode = os.stat(path).st_mode
        os.chmod(path, mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    except OSError:
        pass


def _prepend_to_path(folder) -> None:
    folder = str(folder)
    parts = os.environ.get("PATH", "").split(os.pathsep)
    if folder not in parts:
        os.environ["PATH"] = folder + os.pathsep + os.environ.get("PATH", "")


def _find_in_tree(root: Path, filename: str, parent_name: str | None = None) -> str | None:
    if not root.is_dir():
        return None
    for dirpath, _dirs, files in os.walk(root):
        if filename in files and (parent_name is None or os.path.basename(dirpath) == parent_name):
            return os.path.join(dirpath, filename)
    return None


def _download_and_extract(url: str, dest_dir: Path, log) -> None:
    """Baja un .zip/.tar.gz con timeout y limite de tamano, y lo extrae de forma segura."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        archive = os.path.join(tmp, "download.bin")
        log(f"[*] Descargando {url} ...")
        req = urllib.request.Request(url, headers={"User-Agent": "AzuModification-Prereqs"})
        size = 0
        with urllib.request.urlopen(req, timeout=DOWNLOAD_TIMEOUT) as r, open(archive, "wb") as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_DOWNLOAD_BYTES:
                    raise PrereqError("la descarga supera el tamano maximo permitido")
                f.write(chunk)
        log("[*] Descarga completa, extrayendo...")
        if zipfile.is_zipfile(archive):
            _safe_extract_zip(archive, dest_dir)
        elif tarfile.is_tarfile(archive):
            with tarfile.open(archive) as tf:
                try:
                    tf.extractall(dest_dir, filter="data")   # bloquea rutas fuera de dest_dir
                except TypeError:                            # Python < 3.12
                    _safe_extract_tar(tf, dest_dir)
        else:
            raise PrereqError("el archivo descargado no es .zip ni .tar.gz")
    log(f"[*] Listo en {dest_dir}")


def _inside(base: Path, target: Path) -> bool:
    try:
        target.resolve().relative_to(base.resolve())
        return True
    except ValueError:
        return False


def _safe_extract_zip(archive: str, dest: Path) -> None:
    with zipfile.ZipFile(archive) as zf:
        for member in zf.infolist():
            if not _inside(dest, dest / member.filename):
                raise PrereqError(f"ruta peligrosa en el zip: {member.filename}")
        zf.extractall(dest)


def _safe_extract_tar(tf: tarfile.TarFile, dest: Path) -> None:
    for member in tf.getmembers():
        if not _inside(dest, dest / member.name) or member.issym() or member.islnk():
            raise PrereqError(f"entrada peligrosa en el tar: {member.name}")
    tf.extractall(dest)


# ------------------------------------------------------------------ Java

def _java_candidates() -> list[str]:
    cands: list[str] = []
    jh = os.environ.get("JAVA_HOME")
    if jh:
        cands.append(os.path.join(jh, "bin", JAVA_EXE))
    found = _find_in_tree(prereqs_dir() / "jre", JAVA_EXE, "bin")
    if found:
        cands.append(found)
    if not paths.IS_WIN:
        cands += [
            "/home/linuxbrew/.linuxbrew/bin/java",
            os.path.expanduser("~/.linuxbrew/bin/java"),
            "/usr/bin/java",
            "/usr/local/bin/java",
        ]
        for base in ("/usr/lib/jvm", "/usr/lib64/jvm"):
            if os.path.isdir(base):
                cands += [os.path.join(base, d, "bin", "java") for d in sorted(os.listdir(base))]
    return cands


def find_java() -> str | None:
    """Ruta de java (PATH, JAVA_HOME, JRE portable descargado, rutas comunes). Con cache."""
    global _java_cache
    if _java_cache and os.path.isfile(_java_cache):
        return _java_cache
    found = shutil.which("java")
    if not found:
        found = next((c for c in _java_candidates() if os.path.isfile(c) and os.access(c, os.X_OK)), None)
    if found:
        _java_cache = found
        _prepend_to_path(os.path.dirname(found))   # para que ffdec.sh/ffdec.bat tambien lo encuentren
    return found


def _adoptium_os_arch() -> tuple[str, str]:
    os_name = "windows" if paths.IS_WIN else ("mac" if paths.IS_MAC else "linux")
    arch = "aarch64" if platform.machine().lower() in ("aarch64", "arm64") else "x64"
    return os_name, arch


_RETRY_AFTER = 300          # s: no reintentar una descarga fallida en cada llamada a FFDec
_java_failed_at = 0.0


def ensure_java(log=_default_log) -> str | None:
    global _java_failed_at
    with _lock:
        found = find_java()
        if found:
            return found
        if _java_failed_at and time.monotonic() - _java_failed_at < _RETRY_AFTER:
            return None
        found = _download_java(log)
        if not found:
            _java_failed_at = time.monotonic()
        return found


def _download_java(log) -> str | None:
    jre_dir = prereqs_dir() / "jre"
    log("[*] Java no encontrado, descargando un JRE portable (una sola vez, puede tardar)...")
    os_name, arch = _adoptium_os_arch()
    url = (f"https://api.adoptium.net/v3/binary/latest/17/ga/{os_name}/{arch}/jre/"
           "hotspot/normal/eclipse?project=jdk")
    try:
        _download_and_extract(url, jre_dir, log)
    except Exception as e:
        log(f"[!] No se pudo instalar Java automaticamente: {e}. "
            "Instala un JDK/JRE a mano si el resto falla "
            "(en Bazzite: brew install openjdk, o dentro de distrobox).")
        return None

    java_bin = _find_in_tree(jre_dir, JAVA_EXE, "bin")
    if not java_bin:
        log("[!] Se descargo el JRE pero no se encontro bin/java adentro.")
        return None
    # el zip/tar puede perder el bit de ejecucion: se lo devolvemos a todo bin/
    bin_dir = os.path.dirname(java_bin)
    for name in os.listdir(bin_dir):
        _make_executable(os.path.join(bin_dir, name))
    log(f"[*] Java portable listo: {java_bin}")
    return find_java()


# ------------------------------------------------------------------ FFDec

def _jar_candidates() -> list[str]:
    cands = [str(prereqs_dir() / "ffdec" / "ffdec.jar")]
    root = paths.project_root()
    if root:                                           # checkout del repo
        cands.insert(0, str(root / "ffdec" / "ffdec.jar"))
    if paths.FROZEN:                                   # build --full: ffdec dentro del ejecutable
        cands.insert(0, str(paths.package_dir().parent / "ffdec" / "ffdec.jar"))
    for name in ("ffdec", "ffdec.sh", "ffdec.bat"):
        found = shutil.which(name)
        if found:
            cands.append(os.path.join(os.path.dirname(os.path.realpath(found)), "ffdec.jar"))
    return cands


def find_ffdec_jar() -> str | None:
    global _jar_cache
    if _jar_cache and os.path.isfile(_jar_cache):
        return _jar_cache
    found = next((c for c in _jar_candidates() if os.path.isfile(c)), None)
    if not found:                                      # el zip puede traer una subcarpeta
        found = _find_in_tree(prereqs_dir() / "ffdec", "ffdec.jar")
    if found:
        _jar_cache = found
    return found


def _launcher_name() -> str:
    return "ffdec.bat" if paths.IS_WIN else "ffdec.sh"


def _setup_launcher(launcher: str) -> None:
    """bit de ejecucion + alias 'ffdec' en Linux/macOS, y la carpeta al PATH."""
    folder = os.path.dirname(launcher)
    if not paths.IS_WIN:
        _make_executable(launcher)
        alias = os.path.join(folder, "ffdec")
        if not os.path.exists(alias):
            try:
                os.symlink(os.path.basename(launcher), alias)
            except OSError:
                try:
                    shutil.copy2(launcher, alias)
                    _make_executable(alias)
                except OSError:
                    pass
    _prepend_to_path(folder)


def ensure_ffdec(log=_default_log) -> bool:
    with _lock:
        if find_ffdec_jar():
            return True
        ffdec_dir = prereqs_dir() / "ffdec"
        launcher = _find_in_tree(ffdec_dir, _launcher_name())
        if launcher:
            _setup_launcher(launcher)
            return True

        log("[*] FFDec no encontrado, descargando (una sola vez)...")
        try:
            _download_and_extract(FFDEC_URL, ffdec_dir, log)
        except Exception as e:
            log(f"[!] No se pudo instalar FFDec automaticamente: {e}. "
                "Instalalo a mano (jindrapetrik/jpexs-decompiler en GitHub).")
            return False

        launcher = _find_in_tree(ffdec_dir, _launcher_name())
        if not launcher:
            log(f"[!] Se descargo FFDec pero no se encontro {_launcher_name()} adentro.")
            return False
        _setup_launcher(launcher)
        log(f"[*] FFDec listo: {launcher}")
        return True


def ensure_all(log=_default_log) -> None:
    """Nunca lanza: si algo falla queda en el log y la app sigue."""
    for step in (ensure_java, ensure_ffdec):
        try:
            step(log=log)
        except Exception as e:
            log(f"[!] Fallo en {step.__name__}: {e}")
