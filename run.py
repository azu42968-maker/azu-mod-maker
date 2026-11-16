"""Punto de entrada: `python run.py` (tambien sirve `PYTHONPATH=src python -m azumod`)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "src"))

from azumod.main import run  # noqa: E402

if __name__ == "__main__":
    run()
