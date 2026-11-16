"""Arranque de la app: ventana pywebview + tareas en segundo plano."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import threading
import traceback

from azumod import paths
from azumod.logutil import log, log_exc
from azumod.services import box

IS_WIN, IS_MAC = paths.IS_WIN, paths.IS_MAC
TITLE = "Azu Modification — Brawlhalla Colour Scheme Editor"


# ------------------------------------------------------------------ errores fatales

def _show_fatal_error(title: str, message: str) -> None:
    log_path = None
    try:
        log_path = paths.data_dir() / "launcher_error.log"      # antes se escribia dentro del codigo fuente
        with open(log_path, "a", encoding="utf-8") as f:
            f.write("\n" + "=" * 70 + "\n" + message)
    except OSError:
        log_path = None
    full = message + (f"\n\n(Guardado en: {log_path})" if log_path else "")

    if IS_WIN:
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(0, full, title, 0x10)
            return
        except Exception:
            pass
    else:
        for cmd in (["kdialog", "--title", title, "--error", full],
                    ["zenity", "--error", "--title", title, "--no-markup", "--text", full]):
            if shutil.which(cmd[0]):
                try:
                    subprocess.run(cmd, check=False)
                    return
                except OSError:
                    pass
    try:
        import tkinter as tk
        from tkinter import messagebox
        root = tk.Tk()
        root.withdraw()
        messagebox.showerror(title, full)
        root.destroy()
        return
    except Exception:
        pass
    print(full)


def _import_webview():
    try:
        import webview
        return webview
    except Exception:
        _show_fatal_error(
            "Azu Modification — Error al iniciar",
            "No se pudo cargar pywebview o su motor grafico.\n"
            "En Linux instala uno de estos en tu venv:\n"
            "  pip install \"pywebview[qt]\"     (recomendado en KDE/Bazzite)\n"
            "  pip install \"pywebview[gtk]\"    (necesita PyGObject + WebKit2GTK del sistema)\n\n"
            + traceback.format_exc())
        sys.exit(1)


# ------------------------------------------------------------------ Qt (Linux)

def _patch_qt_downloads() -> None:
    """Arregla las descargas (Fast export, Download SVG/PNG/ZIP...) con el backend Qt.

    pywebview 6.x llama a QWebEngineDownloadRequest.setPath(), que NO existe en PyQt6/Qt6
    (ahi se usan setDownloadDirectory()/setDownloadFileName()); al hacer click en un
    <a download> PyQt6 abortaba todo el proceso. Esta version usa el nombre sugerido por la
    pagina, guarda con la API de Qt6 y nunca deja escapar una excepcion del slot.
    En GTK/Windows/macOS no hace nada."""
    if IS_WIN or IS_MAC:
        return
    try:
        from webview.platforms import qt as _qt
        BrowserView, QFileDialog = _qt.BrowserView, _qt.QFileDialog
    except Exception:
        return

    import re
    from pathlib import Path

    def on_download_requested(self, download):
        try:
            try:
                name = download.suggestedFileName() or ""
            except Exception:
                name = ""
            name = re.sub(r'[\\/:*?"<>|]+', "_", name or os.path.basename(download.url().path()) or "download")
            downloads = Path.home() / "Downloads"
            start = downloads if downloads.is_dir() else Path.home()
            path, _ = QFileDialog.getSaveFileName(self, "Guardar archivo", str(start / name))
            if not path:
                download.cancel()
                return
            if hasattr(download, "setDownloadDirectory"):          # Qt6
                download.setDownloadDirectory(os.path.dirname(path))
                download.setDownloadFileName(os.path.basename(path))
            else:                                                   # Qt5
                download.setPath(path)
            download.accept()
        except Exception:
            log_exc("[!] Fallo al guardar la descarga")
            try:
                download.cancel()
            except Exception:
                pass

    BrowserView.on_download_requested = on_download_requested


def _harden_qt() -> None:
    if IS_WIN or IS_MAC:
        return

    def safe_excepthook(exc_type, exc, tb):
        # PyQt6 aborta el proceso si un slot lanza sin manejar: se registra y la app sigue viva.
        log("[!] Excepcion no manejada (ignorada):\n" + "".join(traceback.format_exception(exc_type, exc, tb)))

    sys.excepthook = safe_excepthook
    if os.path.exists("/run/.containerenv"):
        # Dentro de distrobox Chromium no puede usar su sandbox ni la GPU.
        os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS", "--no-sandbox --disable-gpu")


# ------------------------------------------------------------------ tareas en segundo plano

_UPDATE_BANNER_JS = """
(function (msg) {
  if (document.getElementById('azu-update-banner')) return;
  var box = document.createElement('div');
  box.id = 'azu-update-banner';
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:99999;max-width:360px;' +
    'padding:12px 14px;border-radius:10px;background:#1f2937;color:#fff;' +
    'font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);' +
    'display:flex;gap:10px;align-items:flex-start';
  var text = document.createElement('div');
  text.style.flex = '1';
  text.textContent = msg;
  var close = document.createElement('button');
  close.textContent = '\\u00d7';
  close.style.cssText = 'background:none;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1';
  close.onclick = function () { box.remove(); };
  box.appendChild(text);
  box.appendChild(close);
  document.body.appendChild(box);
})(__MSG__);
"""


def _run_safely(name, fn, *args):
    try:
        return fn(*args)
    except Exception:
        log_exc(f"[!] Fallo en la tarea '{name}'")


def _task_web_update(window):
    from azumod.services import websync
    res = websync.sync(log=log)
    log(f"[web-update] {res}")
    if res.get("status") != "staged":
        return
    msg = f"Update {res.get('version', '')} downloaded. Close and reopen the app to apply it."
    try:
        window.events.loaded.wait(30)
    except Exception:
        pass
    window.evaluate_js(_UPDATE_BANNER_JS.replace("__MSG__", json.dumps(msg)))


def _task_content(window):
    from azumod.api import notify_content_updated
    from azumod.services import content, sync
    content.seed_bundled()
    res = sync.ContentSync(
        prerenders_dir=content.prerenders_dir(), sprite_types_dir=content.sprite_types_dir(),
        state_dir=paths.data_dir("sync")).sync()
    log(f"[sync] {res}")
    notify_content_updated(window, res)


def _task_prereqs():
    from azumod.services import prereqs
    prereqs.ensure_all(log=log)


def _background_tasks(window):
    """Corre DESPUES de que la ventana cargo. Antes Java/FFDec (descarga de cientos de MB), la
    semilla de PreRenders y la sincronizacion bloqueaban la apertura de la ventana."""
    for name, fn, args in (("prerequisitos", _task_prereqs, ()),
                           ("actualizar web", _task_web_update, (window,)),
                           ("contenido", _task_content, (window,))):
        threading.Thread(target=_run_safely, args=(name, fn, *args), name=f"azu-{name}", daemon=True).start()


# ------------------------------------------------------------------ main

def main() -> None:
    log(f"=== Azu Modification iniciado (frozen={paths.FROZEN}) ===")
    webview = _import_webview()

    from azumod.api import Api
    from azumod.services import websync

    try:
        websync.seed()                           # aplica la web descargada en la sesion anterior
    except Exception:
        log_exc("seed web")

    index = websync.web_path("ui/index.html") or str(paths.ui_dir() / "index.html")
    if not os.path.exists(index):
        raise FileNotFoundError(f"No se encontró el archivo: {index}")

    _harden_qt()
    webview.settings["ALLOW_DOWNLOADS"] = True
    _patch_qt_downloads()

    holder = {"window": None}
    api = Api(get_window=lambda: holder["window"], webview_module=webview)
    window = webview.create_window(
        title=TITLE, url=index, js_api=api, width=1280, height=800,
        resizable=True, min_size=(900, 600), maximized=True)
    holder["window"] = window

    webview.start(func=_background_tasks, args=(window,), debug=False, private_mode=False,
                  storage_path=str(paths.data_dir("webview_data")))


def run() -> None:
    # Si hay un distrobox configurado (AZU_BOX / config.json / unico box) la app se relanza ahi
    # dentro, donde estan Java, FFDec y pywebview. AZU_NO_BOX=1 lo evita.
    box.relaunch_in_box_if_needed()
    try:
        main()
    except Exception:
        _show_fatal_error("Azu Modification — Error",
                          "El programa encontró un error y tuvo que cerrarse.\n\n" + traceback.format_exc())
        sys.exit(1)


if __name__ == "__main__":
    run()
