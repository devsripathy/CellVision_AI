"""Reproducible benchmark runner for CellVision AI.

Evaluates Global Otsu, Local Adaptive, and Otsu+Watershed across:
1. CellVision Synthetic Fluorescence Benchmark (20 frames, 256x256, exact GT)
2. CTC Fluo-N2DH-SIM+ Seq 01 (simulated Hoechst HL60 nuclei, exact CTC GT)
3. CTC Fluo-N2DH-GOWT1 Seq 01 (real confocal GFP mouse stem cells, CTC silver/TRA GT)

Saves structured results to `results/benchmark_results.json`, `results/benchmark_summary.csv`,
and comparison figures to `results/benchmark_comparison.png`.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.dataset_catalog import load_catalog_dataset  # noqa: E402
from app.services.preprocessing import PreprocessingParams  # noqa: E402
from app.services.segmentation import SegmentationParams  # noqa: E402
from app.services.tracking import TrackingParams  # noqa: E402
from app.services.validation import run_segmentation_benchmark  # noqa: E402


def main() -> None:
    results_dir = ROOT / "results"
    results_dir.mkdir(parents=True, exist_ok=True)

    configs = [
        {
            "dataset_id": "synthetic_benchmark",
            "max_frames": 20,
            "preproc": PreprocessingParams(background_method="tophat", background_radius=25, gaussian_sigma=1.0),
            "seg": SegmentationParams(min_object_area=20, watershed_min_distance=8),
            "trk": TrackingParams(method="trackpy", search_range_px=25.0, memory_frames=2, min_track_length=2),
        },
        {
            "dataset_id": "ctc_sim_01",
            "max_frames": 30,
            "preproc": PreprocessingParams(background_method="tophat", background_radius=40, gaussian_sigma=1.2),
            "seg": SegmentationParams(method="watershed", threshold_scale=0.85, adaptive_block_size=75, adaptive_offset=-0.01, min_object_area=120, watershed_min_distance=18),
            "trk": TrackingParams(method="trackpy", search_range_px=35.0, memory_frames=2, min_track_length=2),
        },
        {
            "dataset_id": "ctc_gowt1_01",
            "max_frames": 30,
            "preproc": PreprocessingParams(background_method="tophat", background_radius=55, gaussian_sigma=1.5),
            "seg": SegmentationParams(method="watershed", threshold_scale=0.65, adaptive_block_size=85, adaptive_offset=-0.015, min_object_area=180, watershed_min_distance=20),
            "trk": TrackingParams(method="trackpy", search_range_px=40.0, memory_frames=2, min_track_length=2),
        },
    ]

    all_benchmarks = []
    flat_rows = []

    for cfg in configs:
        did = cfg["dataset_id"]
        try:
            seq = load_catalog_dataset(did, max_frames=cfg["max_frames"])
        except Exception as exc:
            print(f"Skipping {did}: {exc}")
            continue

        cfg["trk"].pixel_size_um = seq.pixel_size_um
        cfg["trk"].frame_interval_s = seq.frame_interval_s
        print(f"Running benchmark on {seq.source_name} ({seq.num_frames} frames, {seq.width}x{seq.height})...")

        bm = run_segmentation_benchmark(
            seq,
            preproc_params=cfg["preproc"],
            methods=["otsu", "adaptive", "watershed"],
            base_seg_params=cfg["seg"],
            tracking_params=cfg["trk"],
        )
        all_benchmarks.append(bm)

        for comp in bm["comparisons"]:
            sem = comp["semantic_metrics"] or {}
            inst = comp["instance_metrics"] or {}
            trk = comp["tracking_metrics"] or {}
            flat_rows.append(
                {
                    "dataset": bm["dataset_name"],
                    "is_synthetic": bm["is_synthetic"],
                    "frames": bm["dataset_dimensions"]["num_frames"],
                    "resolution": f"{bm['dataset_dimensions']['width']}x{bm['dataset_dimensions']['height']}",
                    "method": comp["method"],
                    "total_time_ms": comp["total_pipeline_time_ms"],
                    "detections": comp["total_detections"],
                    "tracks": comp["total_tracks"],
                    "iou": sem.get("iou"),
                    "dice": sem.get("dice"),
                    "precision": sem.get("precision"),
                    "recall": sem.get("recall"),
                    "object_f1": inst.get("object_f1"),
                    "mota": trk.get("mota"),
                    "track_completeness": trk.get("mean_track_completeness"),
                }
            )

    (results_dir / "benchmark_results.json").write_text(json.dumps(all_benchmarks, indent=2), encoding="utf-8")
    df = pd.DataFrame(flat_rows)
    df.to_csv(results_dir / "benchmark_summary.csv", index=False)
    print("\n=== BENCHMARK SUMMARY ===")
    print(df.to_string(index=False))

    # Plot summary figure
    if not df.empty:
        datasets = df["dataset"].unique().tolist()
        fig, axes = plt.subplots(1, len(datasets), figsize=(5.5 * len(datasets), 4.2), dpi=150)
        if len(datasets) == 1:
            axes = [axes]
        for ax, ds_name in zip(axes, datasets):
            sub = df[df["dataset"] == ds_name]
            x = range(len(sub))
            w = 0.25
            ax.bar([i - w for i in x], sub["iou"].fillna(0), width=w, label="IoU", color="#06b6d4")
            ax.bar(x, sub["dice"].fillna(0), width=w, label="Dice", color="#10b981")
            ax.bar([i + w for i in x], sub["object_f1"].fillna(0), width=w, label="Object F1", color="#f59e0b")
            ax.set_xticks(list(x))
            ax.set_xticklabels([m.upper() for m in sub["method"]])
            ax.set_ylim(0, 1.05)
            ax.set_title(ds_name[:34], fontsize=9)
            ax.grid(axis="y", alpha=0.3)
            ax.legend(fontsize=8)
        fig.suptitle("CellVision AI — Segmentation Baseline Comparison", fontsize=11, fontweight="bold")
        plt.tight_layout()
        fig.savefig(results_dir / "benchmark_comparison.png", dpi=150)
        plt.close(fig)


if __name__ == "__main__":
    main()
