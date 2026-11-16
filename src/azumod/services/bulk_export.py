"""Reemplaza shapes de un SWF cualquiera por SVGs, en tandas para no pasar el limite de la linea de comandos."""
from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path

from azumod import paths
from azumod.services import installer as inj

MAX_CMDLINE_CHARS = 7500 if paths.IS_WIN else 100000


def _chunks(pairs, base_len: int):
    chunks, current, size = [], [], base_len
    for char_id, svg_path in pairs:
        pair_len = len(char_id) + len(svg_path) + 2
        if current and size + pair_len > MAX_CMDLINE_CHARS:
            chunks.append(current)
            current, size = [], base_len
        current.append((char_id, svg_path))
        size += pair_len
    if current:
        chunks.append(current)
    return chunks


def replace_shapes(target_swf: Path, shapes: list, ffdec_path=None, progress=None) -> dict:
    """shapes: [{"characterId": int, "svg": str}]. El swf original solo se toca si TODO salio bien."""
    try:
        ffdec = inj.find_ffdec(ffdec_path)
    except inj.InjectError as e:
        return {"success": False, "message": str(e)}

    total = len(shapes)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            pairs, skipped = [], 0
            for i, shape in enumerate(shapes):
                char_id, svg_text = shape.get("characterId"), shape.get("svg")
                if char_id is None or not svg_text:
                    skipped += 1
                    continue
                svg_path = tmp_dir / f"shape_{i}.svg"
                svg_path.write_text(svg_text, encoding="utf-8")
                pairs.append((str(char_id), str(svg_path)))

            if not pairs:
                return {"success": False, "message": "No hay shapes validas para exportar."}

            final_tmp = tmp_dir / "final_result.swf"
            base_len = len(ffdec) + len("-replace") + len(str(target_swf)) + len(str(final_tmp)) + 40
            chunks = _chunks(pairs, base_len)

            current_in, done = target_swf, 0
            for idx, chunk in enumerate(chunks):
                step_out = final_tmp if idx == len(chunks) - 1 else tmp_dir / f"step_{idx}.swf"
                args = ["-replace", str(current_in), str(step_out)]
                for char_id, svg_path in chunk:
                    args += [char_id, svg_path]
                result = inj.run_ffdec(ffdec, args)
                if result.returncode != 0 or not step_out.exists():
                    return {"success": False, "message": (
                        f"FFDec no pudo reemplazar la tanda {idx + 1}/{len(chunks)} "
                        "(revisa update.log para el detalle). El .swf original no fue tocado.")}
                current_in = step_out
                done += len(chunk)
                if progress:
                    progress(done, total)

            backup = target_swf.with_suffix(target_swf.suffix + ".bak")
            if not backup.exists():
                shutil.copy2(target_swf, backup)
            os.replace(final_tmp, target_swf) if final_tmp.parent == target_swf.parent else shutil.move(str(final_tmp), str(target_swf))
    except (inj.InjectError, OSError) as e:
        return {"success": False, "message": f"Fallo el export a SWF: {e}"}

    message = f'{len(pairs)}/{total} shape(s) reemplazadas en "{target_swf.name}"'
    if len(chunks) > 1:
        message += f" ({len(chunks)} tandas de FFDec)"
    if skipped:
        message += f" ({skipped} omitidas por datos incompletos)"
    return {"success": True, "message": message, "path": str(target_swf)}
