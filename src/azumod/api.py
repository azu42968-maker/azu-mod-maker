"""API que expone la ventana (window.pywebview.api.*). Solo traduce llamadas a los servicios.

Los nombres y el orden de los argumentos son los que usa ui/app.js: no cambiarlos sin tocar la UI.
"""
from __future__ import annotations

import json
from pathlib import Path

from azumod import config, paths
from azumod.logutil import log
from azumod.services import (bulk_export, content, discovery, profiles, relinker, schemes,
                             websync)
from azumod.services import installer as inj

_TEAM_UNSUPPORTED = {"success": False, "message": "Team colors no está disponible en esta build.",
                     "output_path": None, "injected": False}


class Api:
    def __init__(self, get_window=lambda: None, webview_module=None):
        self._get_window = get_window
        self._webview = webview_module

    # ---------------- version / updates
    def get_app_version(self):
        return {"web_version": websync.current_version(), "updater_enabled": websync.enabled()}

    def check_for_updates(self):
        return websync.sync(log=log)

    # ---------------- PreRenders / SpriteTypes
    def list_prerenders(self, sprite_type=None):
        return content.list_prerenders(sprite_type)

    def save_prerender(self, data_url, filename, sprite_type):
        return content.save_prerender(data_url, filename, sprite_type)

    def delete_prerender(self, sprite_type, filename):
        return content.delete_prerender(sprite_type, filename)

    def list_custom_sprite_types(self):
        return content.list_custom_sprite_types()

    def save_sprite_type_xml(self, xml_text, name):
        return content.save_sprite_type_xml(xml_text, name)

    def open_sprite_types_folder(self):
        return content.open_folder(content.sprite_types_dir())

    def open_gamebanana_build_folder(self):
        return content.open_folder(profiles.gamebanana_dir())

    # ---------------- carpeta de Brawlhalla
    def get_brawlhalla_status(self):
        saved = config.get_saved_brawlhalla_path()
        if saved is not None:
            return {"path": str(saved), "source": "saved"}
        auto = inj.find_brawlhalla_dir()
        if auto is not None:
            return {"path": str(auto), "source": "auto"}
        return {"path": None, "source": "none"}

    def _save_brawlhalla_path(self, raw_path):
        if not raw_path:
            return {"success": False, "message": "No indicaste ninguna carpeta."}
        path = Path(raw_path)
        if not path.is_dir():
            return {"success": False, "message": f"'{raw_path}' no es una carpeta valida."}
        if not (path / inj.SWF_NAME).exists():
            return {"success": False, "message": (
                f"No encontre {inj.SWF_NAME} dentro de '{raw_path}'. "
                "Elegi la carpeta donde esta instalado Brawlhalla "
                "(la que tiene BrawlhallaAir.exe adentro).")}
        config.set_brawlhalla_path(path)
        return {"success": True, "message": "Carpeta de Brawlhalla guardada.", "path": str(path)}

    def browse_brawlhalla_folder(self):
        try:
            result = self._window().create_file_dialog(self._webview.FOLDER_DIALOG)
        except Exception as e:
            return {"success": False, "message": f"No pude abrir el selector de carpetas: {e}"}
        if not result:
            return {"success": False, "message": "cancelled"}
        return self._save_brawlhalla_path(result[0])

    def set_brawlhalla_folder(self, raw_path):
        return self._save_brawlhalla_path(raw_path)

    def clear_brawlhalla_folder(self):
        config.clear_brawlhalla_path()
        return self.get_brawlhalla_status()

    # ---------------- colores
    def get_old_color_names(self):
        return schemes.OLD_COLOR_NAMES

    def get_pushbyte_options(self):
        return schemes.get_pushbyte_options()

    def get_dev_mode_status(self):
        return schemes.is_dev_mode_unlocked()

    def unlock_dev_mode(self, code):
        return schemes.unlock_dev_mode(code)

    def get_team_slot_options(self):
        return schemes.get_team_slot_options()

    def install_scheme(self, xml_text, scheme_name, pushbyte_num, do_inject=True, ffdec_path=None,
                       swf_path=None, profile=None):
        base_dir, swf = profiles.resolve(profile, swf_path)
        return schemes.install_scheme_and_inject(
            xml_text=xml_text, scheme_name=scheme_name, pushbyte_num=pushbyte_num, base_dir=base_dir,
            log=log, do_inject=do_inject, ffdec_path=ffdec_path, swf_path=swf)

    def install_team_scheme(self, xml_text, scheme_name, team_slot, do_inject=True, ffdec_path=None,
                            swf_path=None, profile=None):
        if not schemes.get_team_slot_options():
            return dict(_TEAM_UNSUPPORTED)
        base_dir, swf = profiles.resolve(profile, swf_path)
        return schemes.install_team_scheme_and_inject(
            xml_text=xml_text, scheme_name=scheme_name, team_slot=team_slot, base_dir=base_dir,
            log=log, do_inject=do_inject, ffdec_path=ffdec_path, swf_path=swf)

    def list_installed_schemes(self, profile=None):
        return schemes.list_installed_schemes(profiles.base_dir_for(profile))

    def list_installed_team_schemes(self, profile=None):
        return schemes.list_installed_team_schemes(profiles.base_dir_for(profile))

    def uninstall_scheme(self, scheme_name, do_inject=True, ffdec_path=None, swf_path=None, profile=None):
        base_dir, swf = profiles.resolve(profile, swf_path)
        return schemes.uninstall_scheme(scheme_name=scheme_name, base_dir=base_dir, log=log,
                                        do_inject=do_inject, ffdec_path=ffdec_path, swf_path=swf)

    def uninstall_team_scheme(self, team_slot, do_inject=True, ffdec_path=None, swf_path=None, profile=None):
        if not schemes.get_team_slot_options():
            return {"success": False, "message": _TEAM_UNSUPPORTED["message"]}
        base_dir, swf = profiles.resolve(profile, swf_path)
        return schemes.uninstall_team_scheme(team_slot=team_slot, base_dir=base_dir, log=log,
                                             do_inject=do_inject, ffdec_path=ffdec_path, swf_path=swf)

    def reset_all_schemes(self, ffdec_path=None, swf_path=None, profile=None):
        if profile == "gamebanana":
            return profiles.reset_gamebanana()
        return schemes.reset_all_schemes(base_dir=str(paths.data_dir()), ffdec_path=ffdec_path,
                                         swf_path=swf_path, log=log)

    def update_color_values(self, brawlhalla_air_swf_path=None, ffdec_path=None, swf_path=None, profile=None):
        if profile == "gamebanana":
            return relinker.update_color_values_gamebanana(
                brawlhalla_air_swf_path=brawlhalla_air_swf_path, ffdec_path=ffdec_path,
                swf_path=swf_path, log=log)
        base_dir, swf = profiles.resolve(profile, swf_path)
        return relinker.update_color_values(
            brawlhalla_air_swf_path=brawlhalla_air_swf_path, mainmenu_swf_path=swf,
            ffdec_path=ffdec_path, base_dir=base_dir, log=log)

    # ---------------- exportar shapes a un SWF
    def bulk_export_shapes_to_swf(self, shapes, ffdec_path=None):
        if not shapes:
            return {"success": False, "message": "No hay shapes seleccionadas para exportar."}
        try:
            result = self._window().create_file_dialog(
                self._webview.OPEN_DIALOG,
                file_types=("Archivos SWF (*.swf)", "Todos los archivos (*.*)"))
        except Exception as e:
            return {"success": False, "message": f"No pude abrir el selector de archivos: {e}"}
        if not result:
            return {"success": False, "message": "cancelled"}
        target = Path(result[0])
        if not target.is_file():
            return {"success": False, "message": f"'{target}' no es un archivo valido."}
        return bulk_export.replace_shapes(target, shapes, ffdec_path, progress=self._report_progress)

    def _report_progress(self, done, total):
        try:
            self._window().evaluate_js(
                f"window.updateBulkExportProgress && window.updateBulkExportProgress({int(done)}, {int(total)})")
        except Exception:
            pass

    def _window(self):
        window = self._get_window()
        if window is None:
            raise RuntimeError("la ventana todavia no esta lista")
        return window


def notify_content_updated(window, res: dict) -> None:
    """Avisa a la UI que se bajaron PreRenders nuevos (evento 'azu-content-updated')."""
    if not (res.get("updated") or res.get("removed")):
        return
    payload = json.dumps({"updated": res.get("updated", 0), "removed": res.get("removed", 0)})
    try:
        window.events.loaded.wait(60)          # si la pagina aun no cargo, el evento se perderia
    except Exception:
        pass
    window.evaluate_js(f"window.dispatchEvent(new CustomEvent('azu-content-updated', {{detail: {payload}}}));")
