"""Dataset catalog, synthetic benchmark generator, and public dataset loader."""

from __future__ import annotations

import csv
import math
from pathlib import Path
from typing import Any

import numpy as np
import tifffile

from app.core.config import settings
from app.core.exceptions import DatasetNotFoundError
from app.services.ingestion import ImageSequenceData, ingest_directory


def generate_synthetic_fluorescence_sequence(
    num_frames: int = 20,
    height: int = 256,
    width: int = 256,
    num_objects: int = 12,
    seed: int = 42,
) -> ImageSequenceData:
    """Generate a reproducible synthetic fluorescence time-lapse with analytical ground truth.

    Models:
    - Gaussian-convolved elliptical fluorescent nuclei/vesicles
    - Combined directed drift + Brownian diffusion
    - Non-uniform illumination vignette + exponential photobleaching
    - Poisson shot noise + Gaussian camera readout noise
    - Controlled transient 1-frame disappearance on 2 objects to test gap-closing
    """
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float64)

    # Smooth uneven illumination field (vignetting + gentle gradient)
    cy_ill, cx_ill = height * 0.45, width * 0.52
    r2 = ((yy - cy_ill) / height) ** 2 + ((xx - cx_ill) / width) ** 2
    illumination = 1.0 - 0.28 * r2

    # Initialize particle kinematics
    margin = 24.0
    xs = rng.uniform(margin, width - margin, size=num_objects)
    ys = rng.uniform(margin, height - margin, size=num_objects)
    vx = rng.uniform(-1.6, 1.6, size=num_objects)
    vy = rng.uniform(-1.6, 1.6, size=num_objects)
    radii_x = rng.uniform(6.0, 10.5, size=num_objects)
    radii_y = rng.uniform(5.5, 9.5, size=num_objects)
    angles = rng.uniform(0.0, math.pi, size=num_objects)
    peak_amps = rng.uniform(1800.0, 3200.0, size=num_objects)

    frames = np.zeros((num_frames, 1, height, width), dtype=np.uint16)
    gt_masks = np.zeros((num_frames, height, width), dtype=np.int32)
    gt_tracks: list[dict] = []

    for f in range(num_frames):
        clean_signal = np.zeros((height, width), dtype=np.float64)
        mask_frame = np.zeros((height, width), dtype=np.int32)
        bleach_factor = math.exp(-0.012 * f)

        for idx in range(num_objects):
            if f > 0:
                xs[idx] += vx[idx] + rng.normal(0.0, 0.85)
                ys[idx] += vy[idx] + rng.normal(0.0, 0.85)
                # Reflective boundary inside field of view
                if xs[idx] < margin or xs[idx] > width - margin:
                    vx[idx] *= -1.0
                    xs[idx] = float(np.clip(xs[idx], margin, width - margin))
                if ys[idx] < margin or ys[idx] > height - margin:
                    vy[idx] *= -1.0
                    ys[idx] = float(np.clip(ys[idx], margin, height - margin))

            # Simulate temporary out-of-focus fade on object 1 at frame 8 and object 4 at frame 13
            if (idx == 1 and f == 8) or (idx == 4 and f == 13):
                continue

            dx = xx - xs[idx]
            dy = yy - ys[idx]
            cos_a = math.cos(angles[idx])
            sin_a = math.sin(angles[idx])
            xr = dx * cos_a + dy * sin_a
            yr = -dx * sin_a + dy * cos_a
            norm_r2 = (xr / radii_x[idx]) ** 2 + (yr / radii_y[idx]) ** 2

            # Sharp nuclear fluorescence profile (super-Gaussian edge) with exact footprint at norm_r2 <= 1.0
            blob = peak_amps[idx] * bleach_factor * np.exp(-1.15 * (norm_r2 ** 1.4))
            clean_signal += blob

            footprint = norm_r2 <= 1.0
            mask_frame[footprint] = idx + 1

            gt_tracks.append(
                {
                    "track_id": idx + 1,
                    "frame": f,
                    "centroid_x": round(float(xs[idx]), 3),
                    "centroid_y": round(float(ys[idx]), 3),
                }
            )

        bg_level = 320.0 * illumination
        expected_counts = np.clip(bg_level + clean_signal * illumination, 1.0, 65000.0)
        # Poisson shot noise + Gaussian camera readout noise (sigma=18 ADU)
        noisy = rng.poisson(expected_counts).astype(np.float64) + rng.normal(0.0, 18.0, size=(height, width))
        frames[f, 0] = np.clip(np.round(noisy), 0, 65535).astype(np.uint16)
        gt_masks[f] = mask_frame

    return ImageSequenceData(
        data=frames,
        source_name="Synthetic Fluorescence Vesicle/Nuclei Time-Lapse (Benchmark)",
        modality="Synthetic 16-bit Fluorescence Microscopy (Poisson-Gaussian PSF model)",
        dtype_name="uint16",
        axis_interpretation="Generated synthetic stack (T=20, C=1, Y=256, X=256)",
        warnings=[
            "This is a synthetic computational benchmark dataset with exact analytical masks and trajectories — not biological experimental data."
        ],
        pixel_size_um=None,
        frame_interval_s=None,
        ground_truth_masks=gt_masks,
        ground_truth_tracks=gt_tracks,
        is_synthetic=True,
        license_info="MIT License (CellVision AI Synthetic Benchmark Generator)",
    )


def _load_ctc_tra_masks(tra_dir: Path, num_frames: int) -> tuple[np.ndarray | None, list[dict] | None]:
    """Load Cell Tracking Challenge TRA ground-truth masks and extract centroids/tracks."""
    if not tra_dir.exists():
        return None, None
    mask_files = sorted(tra_dir.glob("man_track*.tif"))
    if len(mask_files) < num_frames:
        return None, None
    mask_files = mask_files[:num_frames]

    masks = np.stack([tifffile.imread(str(p)).astype(np.int32) for p in mask_files], axis=0)
    tracks: list[dict] = []
    for f_idx in range(num_frames):
        m = masks[f_idx]
        lbls = np.unique(m)
        for lbl in lbls:
            if lbl <= 0:
                continue
            ys, xs = np.nonzero(m == lbl)
            if xs.size > 0:
                tracks.append(
                    {
                        "track_id": int(lbl),
                        "frame": int(f_idx),
                        "centroid_x": round(float(np.mean(xs)), 3),
                        "centroid_y": round(float(np.mean(ys)), 3),
                    }
                )
    return masks, tracks


def _load_ctc_seg_masks(seg_dir: Path, num_frames: int) -> dict[int, np.ndarray]:
    """Load sparse or dense CTC silver/gold segmentation reference masks keyed by frame index."""
    out: dict[int, np.ndarray] = {}
    if not seg_dir.exists():
        return out
    for p in sorted(seg_dir.glob("man_seg*.tif")):
        digits = "".join(ch for ch in p.stem if ch.isdigit())
        if digits:
            f_idx = int(digits)
            if 0 <= f_idx < num_frames:
                out[f_idx] = tifffile.imread(str(p)).astype(np.int32)
    return out


def list_available_datasets() -> list[dict[str, Any]]:
    """Return catalog of built-in synthetic and locally downloaded public datasets."""
    catalog: list[dict[str, Any]] = [
        {
            "id": "synthetic_benchmark",
            "name": "Synthetic Fluorescence Time-Lapse (20 frames, 256x256)",
            "category": "Synthetic Computational Benchmark",
            "dataset_kind": "built_in_synthetic",
            "organism_sample": "Simulated fluorescent vesicles / nuclei (12 PSF objects)",
            "modality": "Simulated 16-bit Fluorescence",
            "is_synthetic": True,
            "available_locally": True,
            "num_frames": 20,
            "dimensions": "256 x 256 (16-bit)",
            "bit_depth": "16-bit unsigned (uint16)",
            "pixel_size_um": None,
            "frame_interval_s": None,
            "ground_truth": "Exact analytical segmentation masks & trajectories",
            "source": "CellVision AI deterministic generator (seed=42)",
            "citation": "CellVision AI Synthetic Benchmark Suite (MIT License)",
            "license": "MIT License",
        }
    ]

    ext_dir = settings.datasets_dir / "external"
    ctc_candidates = [
        {
            "id": "ctc_gowt1_01",
            "folder": ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01",
            "gt_folder": ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01_GT",
            "st_folder": ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01_ST",
            "name": "CTC Fluo-N2DH-GOWT1 (Seq 01 — Real GFP Mouse Stem Cells)",
            "dataset_kind": "public_real",
            "organism_sample": "Mus musculus GFP-GOWT1 embryonic stem cells",
            "modality": "Confocal Fluorescence (Leica TCS SP5, 63x/1.4 oil)",
            "pixel_size_um": 0.240,
            "frame_interval_s": 300.0,
            "source": "Cell Tracking Challenge / Dr. E. Bartova (IBP Brno)",
            "citation": "Bartova et al., PLoS ONE 2011 (10.1371/journal.pone.0027281); Maska et al., Nature Methods 2023",
            "license": "CTC Conditions of Use (local benchmark only; not mirrored to GitHub)",
        },
        {
            "id": "ctc_sim_01",
            "folder": ext_dir / "ctc" / "Fluo-N2DH-SIM+" / "01",
            "gt_folder": ext_dir / "ctc" / "Fluo-N2DH-SIM+" / "01_GT",
            "st_folder": None,
            "name": "CTC Fluo-N2DH-SIM+ (Seq 01 — Simulated Hoechst HL60 Nuclei)",
            "dataset_kind": "public_simulated",
            "organism_sample": "Simulated human HL60 leukemia cell nuclei (Hoechst stain)",
            "modality": "Simulated Fluorescence (MitoGen / Zeiss Axiovert 100S, 40x/1.3)",
            "pixel_size_um": 0.125,
            "frame_interval_s": 1740.0,
            "source": "Cell Tracking Challenge / Svoboda & Ulman (CBIA, Masaryk University)",
            "citation": "Svoboda & Ulman, IEEE TMI 2017 (10.1109/TMI.2016.2606545)",
            "license": "CTC Conditions of Use (local benchmark only; not mirrored to GitHub)",
        },
    ]

    for item in ctc_candidates:
        folder: Path = item["folder"]
        tifs = sorted(folder.glob("t*.tif")) if folder.exists() else []
        available = len(tifs) > 0
        dims = "Download via scripts/download_datasets.py"
        bit_depth = "8-bit / 16-bit TIFF"
        if available:
            sample = tifffile.imread(str(tifs[0]))
            dims = f"{sample.shape[1]} x {sample.shape[0]} ({sample.dtype})"
            bit_depth = f"{sample.dtype.itemsize * 8}-bit ({sample.dtype})"
        catalog.append(
            {
                "id": item["id"],
                "name": item["name"],
                "category": "Public Benchmark (Cell Tracking Challenge)",
                "dataset_kind": item["dataset_kind"],
                "organism_sample": item["organism_sample"],
                "modality": item["modality"],
                "is_synthetic": "SIM+" in item["id"],
                "available_locally": available,
                "num_frames": len(tifs) if available else None,
                "dimensions": dims,
                "bit_depth": bit_depth,
                "pixel_size_um": item["pixel_size_um"],
                "frame_interval_s": item["frame_interval_s"],
                "ground_truth": "CTC Reference SEG + TRA masks" if available else "Available upon download",
                "source": item["source"],
                "citation": item["citation"],
                "license": item["license"],
            }
        )

    bbbc_dir = ext_dir / "bbbc039" / "images"
    bbbc_tifs = sorted(bbbc_dir.glob("*.tif")) if bbbc_dir.exists() else []
    catalog.append(
        {
            "id": "bbbc039_sample",
            "name": "BBBC039v1 U2OS Hoechst Nuclei (First 12 FOVs Stack)",
            "category": "Public Benchmark (Broad Bioimage Benchmark Collection)",
            "dataset_kind": "public_real",
            "organism_sample": "Homo sapiens U2OS osteosarcoma nuclei (Hoechst 33342)",
            "modality": "Widefield Fluorescence (Hoechst DNA channel, 16-bit)",
            "is_synthetic": False,
            "available_locally": len(bbbc_tifs) > 0,
            "num_frames": min(12, len(bbbc_tifs)) if bbbc_tifs else None,
            "dimensions": "520 x 696 (16-bit)" if bbbc_tifs else "Download via scripts/download_datasets.py",
            "bit_depth": "16-bit unsigned (uint16)",
            "pixel_size_um": None,
            "frame_interval_s": None,
            "ground_truth": "Manual instance segmentation masks (Caicedo et al. 2018)",
            "source": "Broad Bioimage Benchmark Collection (BBBC039v1)",
            "citation": "Ljosa et al., Nature Methods 2012 (10.1038/nmeth.2083)",
            "license": "CC0 1.0 Public Domain",
        }
    )

    return catalog


def preview_catalog_dataset(dataset_id: str) -> dict[str, Any]:
    """Load only frame 0 for quick dataset inspection before running full pipeline."""
    from app.utils.image_io import gray_to_png_base64

    seq = load_catalog_dataset(dataset_id, max_frames=1)
    frame0 = seq.get_frame(0, 0)
    catalog_entry = next((c for c in list_available_datasets() if c["id"] == dataset_id), None)
    return {
        "dataset_id": dataset_id,
        "preview_image_b64": gray_to_png_base64(frame0, colormap="gray"),
        "metadata": seq.summary_metadata(),
        "catalog_info": catalog_entry,
    }


def load_catalog_dataset(dataset_id: str, max_frames: int | None = None) -> ImageSequenceData:
    """Load a registered synthetic or local public dataset into ImageSequenceData."""
    if dataset_id == "synthetic_benchmark":
        seq = generate_synthetic_fluorescence_sequence(num_frames=max_frames or 20)
        return seq

    ext_dir = settings.datasets_dir / "external"
    if dataset_id == "ctc_gowt1_01":
        folder = ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01"
        if not folder.exists():
            raise DatasetNotFoundError(
                "CTC Fluo-N2DH-GOWT1 is not downloaded locally. Run `python scripts/download_datasets.py --dataset gowt1`."
            )
        seq = ingest_directory(
            folder,
            pattern="t*.tif",
            source_name="CTC Fluo-N2DH-GOWT1 (Seq 01)",
            modality="Confocal GFP Fluorescence (Leica TCS SP5, 63x/1.4)",
            pixel_size_um=0.240,
            frame_interval_s=300.0,
        )
        if max_frames and seq.num_frames > max_frames:
            seq.data = seq.data[:max_frames]
        tra_masks, tra_tracks = _load_ctc_tra_masks(
            ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01_GT" / "TRA", seq.num_frames
        )
        # Prefer silver reference segmentation (01_ST/SEG) when full frames match; else use TRA masks
        st_seg = _load_ctc_seg_masks(ext_dir / "ctc" / "Fluo-N2DH-GOWT1" / "01_ST" / "SEG", seq.num_frames)
        if len(st_seg) == seq.num_frames:
            seq.ground_truth_masks = np.stack([st_seg[i] for i in range(seq.num_frames)], axis=0)
        else:
            seq.ground_truth_masks = tra_masks
        seq.ground_truth_tracks = tra_tracks
        seq.is_synthetic = False
        seq.license_info = "Cell Tracking Challenge Conditions of Use (Bártová et al., PLoS ONE 2011; Maška et al., Nature Methods 2023)"
        return seq

    if dataset_id == "ctc_sim_01":
        folder = ext_dir / "ctc" / "Fluo-N2DH-SIM+" / "01"
        if not folder.exists():
            raise DatasetNotFoundError(
                "CTC Fluo-N2DH-SIM+ is not downloaded locally. Run `python scripts/download_datasets.py --dataset sim`."
            )
        seq = ingest_directory(
            folder,
            pattern="t*.tif",
            source_name="CTC Fluo-N2DH-SIM+ (Seq 01)",
            modality="Simulated Hoechst Fluorescence (MitoGen / CytoPacq)",
            pixel_size_um=0.125,
            frame_interval_s=1740.0,
        )
        if max_frames and seq.num_frames > max_frames:
            seq.data = seq.data[:max_frames]
        seg_map = _load_ctc_seg_masks(ext_dir / "ctc" / "Fluo-N2DH-SIM+" / "01_GT" / "SEG", seq.num_frames)
        tra_masks, tra_tracks = _load_ctc_tra_masks(
            ext_dir / "ctc" / "Fluo-N2DH-SIM+" / "01_GT" / "TRA", seq.num_frames
        )
        if len(seg_map) == seq.num_frames:
            seq.ground_truth_masks = np.stack([seg_map[i] for i in range(seq.num_frames)], axis=0)
        else:
            seq.ground_truth_masks = tra_masks
        seq.ground_truth_tracks = tra_tracks
        seq.is_synthetic = True
        seq.warnings.append(
            "CTC Fluo-N2DH-SIM+ is a computer-generated simulation of HL60 nuclei (Svoboda & Ulman, IEEE TMI 2017)."
        )
        seq.license_info = "Cell Tracking Challenge Conditions of Use"
        return seq

    if dataset_id == "bbbc039_sample":
        img_dir = ext_dir / "bbbc039" / "images"
        if not img_dir.exists():
            raise DatasetNotFoundError(
                "BBBC039v1 is not downloaded locally. Run `python scripts/download_datasets.py --dataset bbbc039`."
            )
        tifs = sorted(img_dir.glob("*.tif"))[: (max_frames or 12)]
        seq = ingest_directory(
            img_dir,
            pattern="*.tif",
            source_name="BBBC039v1 U2OS Hoechst Nuclei (Sample Fields)",
            modality="Widefield Fluorescence (Hoechst DNA stain, 16-bit)",
        )
        if len(tifs) < seq.num_frames:
            seq.data = seq.data[: len(tifs)]
        seq.warnings.append(
            "BBBC039v1 consists of independent chemical-screen fields of view (not a biological time-lapse); tracking across frames is disabled/uninformative."
        )
        seq.license_info = "CC0 1.0 Public Domain (Caicedo et al. 2018 / Broad Bioimage Benchmark Collection)"
        return seq

    raise DatasetNotFoundError(f"Unknown dataset_id '{dataset_id}'.")


def save_synthetic_sample_to_disk(output_dir: Path) -> None:
    """Persist a deterministic multi-page TIFF and ground truth files to datasets/synthetic_sample/."""
    output_dir.mkdir(parents=True, exist_ok=True)
    seq = generate_synthetic_fluorescence_sequence(num_frames=20, height=256, width=256, num_objects=12, seed=42)
    tifffile.imwrite(
        str(output_dir / "synthetic_fluorescence_timelapse.tif"),
        seq.data[:, 0, :, :],
        imagej=True,
        metadata={"axes": "TYX"},
    )
    if seq.ground_truth_masks is not None:
        tifffile.imwrite(
            str(output_dir / "synthetic_gt_masks.tif"),
            seq.ground_truth_masks.astype(np.uint16),
            imagej=True,
            metadata={"axes": "TYX"},
        )
    if seq.ground_truth_tracks is not None:
        with open(output_dir / "synthetic_gt_tracks.csv", "w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=["track_id", "frame", "centroid_x", "centroid_y"])
            writer.writeheader()
            writer.writerows(seq.ground_truth_tracks)
