"""Download verified public fluorescence microscopy benchmark datasets locally.

IMPORTANT LICENSE NOTICE:
- Cell Tracking Challenge (CTC) datasets forbid cloning/mirroring onto public
  repositories (Condition 5: https://celltrackingchallenge.net/datasets/).
  Therefore, downloaded archives and extracted frames live inside
  `datasets/external/`, which is excluded by `.gitignore`.
- BBBC039v1 is dedicated to the public domain under CC0 1.0.
"""

from __future__ import annotations

import argparse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXT_DIR = ROOT / "datasets" / "external"

SOURCES = {
    "gowt1": {
        "url": "https://data.celltrackingchallenge.net/training-datasets/Fluo-N2DH-GOWT1.zip",
        "dest": EXT_DIR / "ctc",
        "label": "CTC Fluo-N2DH-GOWT1 (GFP mouse stem cells, ~53 MB)",
    },
    "sim": {
        "url": "https://data.celltrackingchallenge.net/training-datasets/Fluo-N2DH-SIM+.zip",
        "dest": EXT_DIR / "ctc",
        "label": "CTC Fluo-N2DH-SIM+ (Simulated Hoechst HL60 nuclei, ~91 MB)",
    },
    "bbbc039": {
        "url": "https://data.broadinstitute.org/bbbc/BBBC039/images.zip",
        "dest": EXT_DIR / "bbbc039",
        "label": "BBBC039v1 U2OS Hoechst nuclei images (~78 MB, CC0)",
    },
}


def download_and_extract(key: str) -> None:
    info = SOURCES[key]
    dest: Path = info["dest"]
    dest.mkdir(parents=True, exist_ok=True)
    zip_path = dest / f"{key}.zip"
    print(f"Downloading {info['label']} from {info['url']} ...")
    urllib.request.urlretrieve(info["url"], zip_path)
    print(f"Extracting {zip_path.name} into {dest} ...")
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(dest)
    zip_path.unlink(missing_ok=True)
    print(f"Done: {key}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Download public microscopy benchmark datasets.")
    parser.add_argument(
        "--dataset",
        choices=["gowt1", "sim", "bbbc039", "all"],
        default="gowt1",
        help="Which public benchmark dataset to download locally (default: gowt1).",
    )
    args = parser.parse_args()
    targets = list(SOURCES.keys()) if args.dataset == "all" else [args.dataset]
    for key in targets:
        download_and_extract(key)


if __name__ == "__main__":
    main()
