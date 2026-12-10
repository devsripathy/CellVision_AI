"""Generate the deterministic synthetic fluorescence sample dataset in datasets/synthetic_sample/."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.dataset_catalog import save_synthetic_sample_to_disk  # noqa: E402


def main() -> None:
    out_dir = ROOT / "datasets" / "synthetic_sample"
    save_synthetic_sample_to_disk(out_dir)
    print(f"Generated synthetic fluorescence sample dataset in: {out_dir}")


if __name__ == "__main__":
    main()
