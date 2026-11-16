"""Generacion del pcode (MultiColorSwap) que se inyecta en el constructor del swf.

Funciones puras: sin disco, sin FFDec. La salida es byte a byte la misma que producia
el codigo anterior (salvo el comentario de los bloques de team color, que ahora es ASCII).
"""
from __future__ import annotations

import xml.etree.ElementTree as ET

TEAM_SLOT_LABELS = {
    "TeamRed1": "TeamRed 1", "TeamRed2": "TeamRed 2", "TeamRed3": "TeamRed 3", "TeamRed4": "TeamRed 4",
    "TeamBlue1": "TeamBlue 1", "TeamBlue2": "TeamBlue 2", "TeamBlue3": "TeamBlue 3", "TeamBlue4": "TeamBlue 4",
    "TeamYellow1": "TeamYellow 1", "TeamYellow2": "TeamYellow 2", "TeamYellow3": "TeamYellow 3", "TeamYellow4": "TeamYellow 4",
    "TeamPurple1": "TeamPurple 1", "TeamPurple2": "TeamPurple 2", "TeamPurple3": "TeamPurple 3", "TeamPurple4": "TeamPurple 4",
}

TEAM_SLOT_ORDER = list(TEAM_SLOT_LABELS)

SWAP_KEY_TO_INDEX = {
    "HairLt_Swap": 1, "Hair_Swap": 2, "HairDk_Swap": 3,
    "Body1VL_Swap": 4, "Body1Lt_Swap": 5, "Body1_Swap": 6, "Body1Dk_Swap": 7,
    "Body1VD_Swap": 8, "Body1Acc_Swap": 9,
    "Body2VL_Swap": 10, "Body2Lt_Swap": 11, "Body2_Swap": 12, "Body2Dk_Swap": 13,
    "Body2VD_Swap": 14, "Body2Acc_Swap": 15,
    "SpecialVL_Swap": 16, "SpecialLt_Swap": 17, "Special_Swap": 18, "SpecialDk_Swap": 19,
    "SpecialVD_Swap": 20, "SpecialAcc_Swap": 21,
    "ClothVL_Swap": 26, "ClothLt_Swap": 27, "Cloth_Swap": 28, "ClothDk_Swap": 29,
    "WeaponVL_Swap": 30, "WeaponLt_Swap": 31, "Weapon_Swap": 32, "WeaponDk_Swap": 33,
    "WeaponAcc_Swap": 34,
}

NUM_COLORS = 35


# ------------------------------------------------------------------ colores

def decode_swap_hex(val) -> int:
    if not val:
        return 0
    val = str(val).removeprefix("#").removeprefix("0x").removeprefix("0X")
    try:
        return int.from_bytes(bytearray.fromhex(val), byteorder="big", signed=False)
    except ValueError:
        return 0


def parse_scheme_xml(xml_text: str) -> dict:
    """XML de un scheme -> {tag: texto}. La raiz puede llamarse como sea (igual que antes)."""
    root = ET.fromstring(xml_text.strip())
    return {child.tag: child.text for child in root}


def colors_from_xml_dict(xml_dict: dict) -> list:
    colors = [0] * NUM_COLORS
    for key, idx in SWAP_KEY_TO_INDEX.items():
        colors[idx] = decode_swap_hex(xml_dict.get(key))
    return colors


# ------------------------------------------------------------------ pcode

_HEAD = '''
method
    name null
    returns null

    body
        maxstack 37
        localcount 14
        initscopedepth 10
        maxscopedepth 11

        code
            getlocal0
            pushscope
            getlocal0
            constructsuper 0
            pushstring "{cls}"
            coerce_s
            setlocal 6
            getlex QName(PackageNamespace("flash.system"),"ApplicationDomain")
            getproperty QName(PackageNamespace("","4"),"currentDomain")
            coerce QName(PackageNamespace("flash.system"),"ApplicationDomain")
            setlocal 4
            getlocal 4
            getlocal 6
            callproperty QName(PackageNamespace("","4"),"hasDefinition"), 1
            iffalse InvalidClass
            getlocal 4
            getlocal 6
            callproperty QName(PackageNamespace("","4"),"getDefinition"), 1
            setlocal 5
'''

_VECTOR_TAIL = '''            getlocal 5
            getproperty QName(PackageNamespace("","4"),"{vec}")
            setlocal 7
'''

_FOOTER = """InvalidClass:
            returnvoid
        end ; code
    end ; body
end ; method"""


def build_header(cls: str, vec: str) -> str:
    return _HEAD.replace("{cls}", cls) + _VECTOR_TAIL.replace("{vec}", vec)


def build_team_header(cls: str) -> str:
    return _HEAD.replace("{cls}", cls)


def build_footer() -> str:
    return _FOOTER


def _array_store(lines: list, colors, arr: str) -> None:
    lines.append("        getlocal 13")
    lines.extend(f"            pushuint {c}" for c in colors)
    lines.append(f"            newarray {NUM_COLORS}")
    lines.append('            coerce QName(PackageNamespace("","4"),"Array")')
    lines.append(f'            initproperty QName(PackageNamespace("","4"),"{arr}")')
    lines.append("")


def build_color_block(name, pushbyte_num, colors, cls, arr) -> str:
    lines = [
        f"            ; ---- {name} (pushbyte {pushbyte_num}) ----",
        "            getlocal 7",
        f"            pushbyte {pushbyte_num}",
        '            getproperty MultinameL([PackageNamespace("","3")])',
        f'            coerce QName(PackageNamespace("","4"),"{cls}")',
        "            setlocal 13",
    ]
    _array_store(lines, colors, arr)
    return "\n".join(lines) + "\n"


def build_team_color_block(slot_name, prop_name, colors, cls, arr) -> str:
    lines = [
        f"            ; ---- {slot_name} ({prop_name}) - acceso directo por nombre, no por indice ----",
        "            getlocal 5",
        f'            getproperty QName(PackageNamespace("","4"),"{prop_name}")',
        f'            coerce QName(PackageNamespace("","4"),"{cls}")',
        "            setlocal 13",
    ]
    _array_store(lines, colors, arr)
    return "\n".join(lines) + "\n"


def build_combined_pcode(cls, vec, arr, installed_normal: dict, installed_team: dict,
                         team_props: dict, on_skip=None) -> str:
    """Pcode con los colores normales (ordenados por pushbyte) y los team colors."""
    parts = [build_header(cls, vec)]
    for name in sorted(installed_normal, key=lambda n: installed_normal[n]["pushbyte"]):
        entry = installed_normal[name]
        parts.append(build_color_block(name, entry["pushbyte"], entry["colors"], cls, arr))
    for slot in TEAM_SLOT_ORDER:
        if slot not in installed_team:
            continue
        prop_name = team_props.get(slot)
        if not prop_name:
            if on_skip:
                on_skip(f'  [!] Slot "{slot}" no tiene propiedad ofuscada conocida, se omite.')
            continue
        parts.append(build_team_color_block(slot, prop_name, installed_team[slot]["colors"], cls, arr))
    parts.append(build_footer())
    return "".join(parts)
