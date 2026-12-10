"""Independently verifiable CTC segmentation & official DET/SEG/TRA evaluation runner.

Reproduces:
1. Single-frame verification with separate original, GT, predicted, TP/FP/FN overlay,
   labeled PNG panels, validation audit checks, and binary mask metrics.
2. Full-sequence official Cell Tracking Challenge evaluation via `py-ctcmetrics`
   (DET, SEG, TRA, OP_CSB, OP_CTB) against `01_GT`.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.ctc_validation import (  # noqa: E402
    evaluate_ctc_sequence_official,
    verify_ctc_frame,
)


def main() -> None:
    out_root = ROOT / "results" / "ctc_verification"
    out_root.mkdir(parents=True, exist_ok=True)

    single_frame_cases = [
        {
            "label": "sim_seq01_f000_otsu_GT",
            "dataset_name": "Fluo-N2DH-SIM+",
            "sequence": "01",
            "frame_index": 0,
            "annotation_tier": "GT",
            "method": "otsu",
        },
        {
            "label": "sim_seq01_f000_watershed_GT",
            "dataset_name": "Fluo-N2DH-SIM+",
            "sequence": "01",
            "frame_index": 0,
            "annotation_tier": "GT",
            "method": "watershed",
        },
        {
            "label": "gowt1_seq01_f002_adaptive_ST",
            "dataset_name": "Fluo-N2DH-GOWT1",
            "sequence": "01",
            "frame_index": 2,
            "annotation_tier": "ST",
            "method": "adaptive",
        },
        {
            "label": "gowt1_seq01_f002_otsu_GT_sparse",
            "dataset_name": "Fluo-N2DH-GOWT1",
            "sequence": "01",
            "frame_index": 2,
            "annotation_tier": "GT",
            "method": "otsu",
        },
    ]

    frame_summaries = []
    for case in single_frame_cases:
        dest = out_root / case["label"]
        res = verify_ctc_frame(
            dataset_name=case["dataset_name"],
            sequence=case["sequence"],
            frame_index=case["frame_index"],
            annotation_tier=case["annotation_tier"],  # type: ignore[arg-type]
            method=case["method"],  # type: ignore[arg-type]
            output_dir=dest,
        )
        bm = res["binary_metrics"]
        im = res["instance_metrics"]
        print(
            f"[FRAME AUDIT] {case['label']} -> "
            f"IoU={bm['iou']:.4f}, Dice={bm['dice']:.4f}, "
            f"Prec={bm['precision']:.4f}, Rec={bm['recall']:.4f}, "
            f"TP={bm['tp_px']}, FP={bm['fp_px']}, FN={bm['fn_px']} | "
            f"warnings={len(res['validation_audit']['warnings'])}"
        )
        frame_summaries.append(
            {
                "case": case["label"],
                "dataset": case["dataset_name"],
                "sequence": case["sequence"],
                "frame": case["frame_index"],
                "tier": case["annotation_tier"],
                "method": case["method"],
                "gt_instances": res["validation_audit"]["conventions"]["gt_instance_count"],
                "pred_instances": res["validation_audit"]["conventions"]["pred_instance_count"],
                "tp_px": bm["tp_px"],
                "fp_px": bm["fp_px"],
                "fn_px": bm["fn_px"],
                "iou": bm["iou"],
                "dice": bm["dice"],
                "precision": bm["precision"],
                "recall": bm["recall"],
                "object_f1": im["object_f1"],
                "sparse_gt_warning": len(res["validation_audit"]["warnings"]) > 0,
            }
        )

    pd.DataFrame(frame_summaries).to_csv(out_root / "single_frame_summary.csv", index=False)

    # Full-sequence official py-ctcmetrics (DET, SEG, TRA, OP_CSB, OP_CTB) evaluation
    official_runs = []
    for ds_name, seq, methods in [
        ("Fluo-N2DH-SIM+", "01", ["otsu", "adaptive", "watershed"]),
        ("Fluo-N2DH-GOWT1", "01", ["otsu", "adaptive", "watershed"]),
    ]:
        for method in methods:
            off = evaluate_ctc_sequence_official(
                dataset_name=ds_name,
                sequence=seq,
                method=method,  # type: ignore[arg-type]
            )
            scores = off["official_ctc_metrics"]
            print(
                f"[OFFICIAL py-ctcmetrics] {ds_name} seq {seq} ({method}) -> "
                f"DET={scores.get('DET')}, SEG={scores.get('SEG')}, TRA={scores.get('TRA')}, "
                f"OP_CSB={scores.get('OP_CSB')}, OP_CTB={scores.get('OP_CTB')}"
            )
            official_runs.append(off)

    (ROOT / "results" / "ctc_official_evaluation.json").write_text(
        json.dumps(official_runs, indent=2), encoding="utf-8"
    )
    flat_off = [
        {
            "evaluator": r["evaluator"],
            "dataset": r["dataset"],
            "sequence": r["sequence"],
            "method": r["method"],
            "num_frames": r["pipeline_stats"]["num_frames"],
            "detections": r["pipeline_stats"]["num_detections"],
            "ctc_tracklets": r["pipeline_stats"]["num_ctc_tracklets"],
            "format_valid": r["format_valid"],
            **r["official_ctc_metrics"],
        }
        for r in official_runs
    ]
    pd.DataFrame(flat_off).to_csv(ROOT / "results" / "ctc_official_evaluation.csv", index=False)


if __name__ == "__main__":
    main()
