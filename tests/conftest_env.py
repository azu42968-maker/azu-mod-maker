"""Aisla cada prueba: datos del usuario en una carpeta temporal y src/ en el path."""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
_HOME = tempfile.mkdtemp(prefix="azumod-test-")
os.environ["XDG_DATA_HOME"] = _HOME
os.environ["APPDATA"] = _HOME
os.environ["AZUMOD_VERBOSE"] = "0"
