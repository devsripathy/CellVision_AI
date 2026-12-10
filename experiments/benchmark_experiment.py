"""Reproducible experiment script comparing preprocessing and segmentation configurations."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from scripts.run_benchmarks import main as run_all_benchmarks  # noqa: E402


if __name__ == "__main__":
    run_all_benchmarks()
