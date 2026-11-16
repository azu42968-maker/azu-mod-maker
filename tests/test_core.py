import json
import tempfile
import unittest
from pathlib import Path

import conftest_env  # noqa: F401  (debe ir primero)

from azumod.services import content, discovery, identifiers, pcode, relinker, schemes
from azumod.services import installer as inj

XML = ("<ColorSchemeType>"
       "<HairLt_Swap>#ff0000</HairLt_Swap><Hair_Swap>0x00ff00</Hair_Swap><Weapon_Swap>zz</Weapon_Swap>"
       "<ClothVL_Swap>ABCDEF</ClothVL_Swap></ColorSchemeType>")


class PcodeTests(unittest.TestCase):
    def test_colors(self):
        c = pcode.colors_from_xml_dict(pcode.parse_scheme_xml(XML))
        self.assertEqual(len(c), pcode.NUM_COLORS)
        self.assertEqual(c[1], 0xFF0000)
        self.assertEqual(c[2], 0x00FF00)
        self.assertEqual(c[32], 0)             # hex invalido -> 0
        self.assertEqual(c[26], 0xABCDEF)

    def test_blocks_sorted_by_pushbyte(self):
        normal = {"B": {"pushbyte": 50, "colors": [0] * 35}, "A": {"pushbyte": 45, "colors": [1] * 35}}
        text = pcode.build_combined_pcode("C", "V", "A1", normal, {}, {})
        self.assertLess(text.index("(pushbyte 45)"), text.index("(pushbyte 50)"))
        self.assertTrue(text.rstrip().endswith("end ; method"))


class SchemeTests(unittest.TestCase):
    def setUp(self):
        self.base = tempfile.mkdtemp()

    def test_install_uninstall_roundtrip(self):
        r = schemes.install_scheme_and_inject(XML, "Mi: Color?", 50, self.base, do_inject=False)
        self.assertTrue(r["success"], r)
        self.assertEqual([s["name"] for s in schemes.list_installed_schemes(self.base)], ["Mi Color"])
        self.assertTrue((Path(self.base) / "export" / "MultiColorSwap.pcode").exists())
        self.assertFalse(schemes.uninstall_scheme("nope", self.base, do_inject=False)["success"])
        self.assertTrue(schemes.uninstall_scheme("Mi Color", self.base, do_inject=False)["success"])
        self.assertEqual(schemes.list_installed_schemes(self.base), [])

    def test_corrupt_store_is_kept_aside(self):
        store = Path(self.base) / "installed_schemes.json"
        store.write_text("{no json", encoding="utf-8")
        self.assertEqual(schemes.load_installed_schemes(str(store)), {})
        self.assertTrue(Path(str(store) + ".corrupt").exists())

    def test_reset_without_swf_is_graceful(self):
        r = schemes.reset_all_schemes(self.base, swf_path=str(Path(self.base) / "missing.swf"))
        self.assertIn("success", r)


class RelinkTests(unittest.TestCase):
    def test_relink_replaces_every_identifier(self):
        normal = {"A": {"pushbyte": 45, "colors": [1] * 35}, "B": {"pushbyte": 46, "colors": [2] * 35}}
        team = {"TeamRed1": {"colors": [3] * 35}, "TeamBlue2": {"colors": [4] * 35}}
        props = {"TeamRed1": "oldR", "TeamBlue2": "oldB"}
        block = pcode.build_combined_pcode("OldCls", "oldVec", "oldArr", normal, team, props)
        out, n = relinker.relink_identifiers(
            block, "NewCls", "newVec", "newArr", new_team={"TeamRed1": "nR", "TeamBlue2": "nB"},
            team_slot_order=["TeamRed1", "TeamBlue2"], log=lambda *_: None)
        for old in ("OldCls", "oldVec", "oldArr", "oldR", "oldB"):
            self.assertNotIn(f'"{old}"', out)
        for new in ("NewCls", "newVec", "newArr", "nR", "nB"):
            self.assertIn(f'"{new}"', out)
        self.assertGreater(n, 4)

    def test_relink_refuses_mismatched_team_slots(self):
        team = {"TeamRed1": {"colors": [3] * 35}}
        block = pcode.build_combined_pcode("C", "v", "a", {}, team, {"TeamRed1": "p"})
        with self.assertRaises(inj.InjectError):
            relinker.relink_identifiers(block, "C2", "v2", "a2", new_team={"TeamRed1": "x"},
                                        team_slot_order=[], log=lambda *_: None)


class DiscoveryTests(unittest.TestCase):
    DUMP = """
package { import haxe.IMap; import haxe.ds.EnumValueMap; import haxe.ds.IntMap; import haxe.ds.StringMap;
public class §Outer§ {
  public static var §vec1§ : Vector.<Foo>;
  public static var §vec2§ : Vector.<Bar>;
  public var §arr1§ : Array;
  public var §arr2§ : Array = null;
  public var x : String = "NO_COLOR_SCHEME";
}}
"""

    def test_find_values(self):
        v = discovery.find_values(self.DUMP, log=lambda *_: None)
        self.assertEqual(v, {"class_name": "Outer", "vector_name": "vec2", "array_name": "arr2"})

    def test_find_team_values(self):
        lines = "\n".join(f'§a§.§p_{n}§ = "{n}" in StringMap.reserved'
                          for n in pcode.TEAM_SLOT_ORDER)
        team = discovery.find_team_values(lines, log=lambda *_: None)
        self.assertEqual(team["TeamBlue3"], "p_TeamBlue3")
        self.assertIsNone(discovery.find_team_values(lines.splitlines()[0], log=lambda *_: None))

    def test_required_imports_filter(self):
        d = Path(tempfile.mkdtemp())
        good = d / "good.as"
        good.write_text("\n".join(discovery.REQUIRED_IMPORTS) + "\nclass A {}", encoding="utf-8")
        bad = d / "bad.as"
        bad.write_text("\n".join(discovery.REQUIRED_IMPORTS) + "\nimport extra.Thing;\nclass B {}", encoding="utf-8")
        self.assertEqual(discovery.find_target_as_file(str(d), log=lambda *_: None), str(good))


class IdentifiersTests(unittest.TestCase):
    def test_defaults_and_user_override_invalidate_cache(self):
        cls, vec, arr = identifiers.get_identifiers()
        self.assertTrue(cls and vec and arr)
        team = identifiers.get_team_props()
        self.assertTrue(identifiers.save("C9", "V9", "A9", team))
        self.assertEqual(identifiers.get_identifiers(), ("C9", "V9", "A9"))
        self.assertFalse(identifiers.save("C9", "V9", "A9", team))   # sin cambios


class ContentTests(unittest.TestCase):
    def test_prerender_roundtrip_and_traversal(self):
        import base64
        url = "data:image/svg+xml;base64," + base64.b64encode(b"<svg/>").decode()
        a = content.save_prerender(url, "x.svg", "color")
        b = content.save_prerender(url, "x.svg", "color")
        self.assertEqual((a["filename"], b["filename"]), ("x.svg", "x (1).svg"))
        files = [e["filename"] for e in content.list_prerenders("color")]
        self.assertEqual(sorted(files), ["x (1).svg", "x.svg"])
        self.assertEqual(content.safe_type("../.."), "_")
        content.save_prerender(url, "y.svg", "../../evil")
        self.assertFalse((content.prerenders_dir().parent.parent / "evil").exists())
        self.assertTrue(content.delete_prerender("color", "x.svg"))
        with self.assertRaises(ValueError):
            content.save_prerender("nope", "z.svg", "color")


if __name__ == "__main__":
    unittest.main()
