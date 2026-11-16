"""ContentSync contra un 'GitHub' falso local (sin red)."""
import hashlib
import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import conftest_env  # noqa: F401


def blob_sha(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


class Fake:
    commit = "a" * 40
    files = {}
    hits = {"commit": 0, "raw": 0, "tree": 0}
    break_path = None


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path
        if p.endswith("/commits/main"):
            Fake.hits["commit"] += 1
            etag = f'"{Fake.commit}"'
            if self.headers.get("If-None-Match") == etag:
                self.send_response(304); self.end_headers(); return
            body = Fake.commit.encode()
            self.send_response(200); self.send_header("ETag", etag)
        elif "/git/trees/" in p:
            Fake.hits["tree"] += 1
            tree = [{"path": k, "type": "blob", "sha": blob_sha(v), "size": len(v)} for k, v in Fake.files.items()]
            tree.append({"path": "README.md", "type": "blob", "sha": "0" * 40, "size": 1})
            tree.append({"path": "PreRenders/../evil.svg", "type": "blob", "sha": "0" * 40, "size": 1})
            body = json.dumps({"tree": tree, "truncated": False}).encode()
            self.send_response(200)
        else:
            Fake.hits["raw"] += 1
            from urllib.parse import unquote
            path = unquote(p.split("/", 3)[3])
            data = Fake.files[path]
            if path == Fake.break_path:
                data = b"corrupt"
            body = data
            self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class SyncTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{cls.srv.server_port}"
        os.environ["AZU_SYNC_API"], os.environ["AZU_SYNC_RAW"] = base + "/api", base + "/raw"
        from azumod.services import sync
        cls.sync = sync

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        d = Path(tempfile.mkdtemp())
        Fake.files = {"PreRenders/color/a (1).svg": b"<svg>a</svg>", "PreRenders/color/b.svg": b"<svg>b</svg>",
                      "SpriteTypes/t.xml": b"<x/>"}
        Fake.commit, Fake.break_path = "a" * 40, None
        Fake.hits.update(commit=0, raw=0, tree=0)
        self.pr, self.st = d / "pr", d / "st"
        self.cs = self.sync.ContentSync(self.pr, self.st, d / "state")

    def test_full_cycle(self):
        r = self.cs.sync()
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["updated"], 3)
        self.assertEqual((self.pr / "color" / "a (1).svg").read_bytes(), b"<svg>a</svg>")   # nombre con espacios/parentesis
        self.assertFalse((self.pr.parent / "evil.svg").exists())                              # ruta con ".." ignorada

        raw_before = Fake.hits["raw"]
        r2 = self.cs.sync()                                   # sin cambios: 304, sin tree ni raw
        self.assertEqual((r2["updated"], Fake.hits["raw"], Fake.hits["tree"]), (0, raw_before, 1))

        Fake.commit = "b" * 40                                # cambia 1 archivo y se borra otro
        Fake.files["PreRenders/color/b.svg"] = b"<svg>B2</svg>"
        del Fake.files["SpriteTypes/t.xml"]
        r3 = self.cs.sync()
        self.assertEqual((r3["updated"], r3["removed"]), (1, 1))
        self.assertEqual(Fake.hits["raw"], raw_before + 1)    # solo bajo el modificado
        self.assertFalse((self.st / "t.xml").exists())

    def test_user_files_are_never_overwritten_or_deleted(self):
        (self.pr / "color").mkdir(parents=True)
        (self.pr / "color" / "b.svg").write_bytes(b"MIO")
        (self.pr / "color" / "propio.svg").write_bytes(b"MIO2")
        self.cs.sync()
        self.assertEqual((self.pr / "color" / "b.svg").read_bytes(), b"MIO")
        self.assertTrue((self.pr / "color" / "propio.svg").exists())

    def test_bad_hash_is_rejected_and_retried(self):
        Fake.break_path = "PreRenders/color/b.svg"
        r = self.cs.sync()
        self.assertFalse(r["ok"])
        self.assertEqual(len(r["failed"]), 1)
        self.assertFalse((self.pr / "color" / "b.svg").exists())
        Fake.break_path = None
        r2 = self.cs.sync()                                   # reintenta solo lo que falto
        self.assertTrue(r2["ok"], r2)
        self.assertEqual(r2["updated"], 1)


if __name__ == "__main__":
    unittest.main()
