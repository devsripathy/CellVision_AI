"""Research Validation & Quantitative Benchmarking Service.

Evaluates segmentation masks against ground truth using:
- Pixel-level IoU (Jaccard), Dice (F1), Precision, Recall, Pixel Accuracy
- Instance-level Object Precision, Recall, F1 (Hungarian bipartite IoU >= 0.5)

Evaluates tracking against ground-truth trajectories when available:
- MOTA, Detection Precision/Recall, ID Switches, Mean Track Completeness

Clearly reports when ground truth is unavailable rather than fabricating accuracy.
"""

from __future__ import annotations

import time
from dataclasses import asdict

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

from app.services.detection import measure_objects_in_frame
from app.services.ingestion import ImageSequenceData
from app.services.preprocessing import PreprocessingParams, preprocess_frame
from app.services.segmentation import SegmentationParams, segment_frame
from app.services.tracking import TrackingParams, track_objects


def compute_semantic_segmentation_metrics(pred_mask: np.ndarray, gt_mask: np.ndarray) -> dict:
    """Compute binary foreground segmentation metrics (IoU, Dice, Precision, Recall)."""
    pred = np.asarray(pred_mask) > 0
    gt = np.asarray(gt_mask) > 0
    if pred.shape != gt.shape:
        raise ValueError(f"Shape mismatch between prediction {pred.shape} and ground truth {gt.shape}.")

    tp = int(np.sum(pred & gt))
    fp = int(np.sum(pred & ~gt))
    fn = int(np.sum(~pred & gt))
    tn = int(np.sum(~pred & ~gt))

    iou = tp / (tp + fp + fn) if (tp + fp + fn) > 0 else (1.0 if tp == 0 and fp == 0 and fn == 0 else 0.0)
    dice = (2.0 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else (1.0 if tp == 0 else 0.0)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    accuracy = (tp + tn) / max(1, pred.size)

    return {
        "iou": round(float(iou), 4),
        "dice": round(float(dice), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "pixel_accuracy": round(float(accuracy), 4),
        "tp_px": tp,
        "fp_px": fp,
        "fn_px": fn,
    }


def compute_instance_matching_metrics(
    pred_labels: np.ndarray,
    gt_labels: np.ndarray,
    iou_threshold: float = 0.5,
) -> dict:
    """Compute instance-level object detection Precision, Recall, and F1 via Hungarian matching."""
    pred = np.asarray(pred_labels, dtype=np.int32)
    gt = np.asarray(gt_labels, dtype=np.int32)

    pred_ids = [int(i) for i in np.unique(pred) if i > 0]
    gt_ids = [int(i) for i in np.unique(gt) if i > 0]

    if not pred_ids and not gt_ids:
        return {
            "object_precision": 1.0,
            "object_recall": 1.0,
            "object_f1": 1.0,
            "mean_matched_iou": 1.0,
            "gt_count": 0,
            "pred_count": 0,
            "matched_count": 0,
        }
    if not pred_ids or not gt_ids:
        return {
            "object_precision": 0.0,
            "object_recall": 0.0,
            "object_f1": 0.0,
            "mean_matched_iou": 0.0,
            "gt_count": len(gt_ids),
            "pred_count": len(pred_ids),
            "matched_count": 0,
        }

    gt_ids_arr = np.asarray(gt_ids, dtype=np.int32)
    pred_ids_arr = np.asarray(pred_ids, dtype=np.int32)
    num_g = len(gt_ids_arr)
    num_p = len(pred_ids_arr)

    gt_max = int(gt_ids_arr[-1])
    pred_max = int(pred_ids_arr[-1])
    gt_lut = np.zeros(gt_max + 1, dtype=np.int32)
    gt_lut[gt_ids_arr] = np.arange(1, num_g + 1, dtype=np.int32)
    pred_lut = np.zeros(pred_max + 1, dtype=np.int32)
    pred_lut[pred_ids_arr] = np.arange(1, num_p + 1, dtype=np.int32)

    g_mapped = gt_lut[gt]
    p_mapped = pred_lut[pred]
    overlap = (g_mapped > 0) & (p_mapped > 0)

    inter_mat = np.zeros((num_g + 1, num_p + 1), dtype=np.float64)
    if np.any(overlap):
        codes = g_mapped[overlap].astype(np.int64) * (num_p + 1) + p_mapped[overlap].astype(np.int64)
        counts = np.bincount(codes, minlength=(num_g + 1) * (num_p + 1))
        inter_mat = counts.reshape(num_g + 1, num_p + 1).astype(np.float64)

    inter_sub = inter_mat[1:, 1:]
    gt_areas = np.bincount(g_mapped.ravel(), minlength=num_g + 1)[1:].astype(np.float64)
    pred_areas = np.bincount(p_mapped.ravel(), minlength=num_p + 1)[1:].astype(np.float64)
    union_sub = gt_areas[:, None] + pred_areas[None, :] - inter_sub
    iou_matrix = np.where(union_sub > 0, inter_sub / union_sub, 0.0)

    row_ind, col_ind = linear_sum_assignment(1.0 - iou_matrix)
    matched_ious = [float(iou_matrix[r, c]) for r, c in zip(row_ind, col_ind) if iou_matrix[r, c] >= iou_threshold]
    tp = len(matched_ious)
    prec = tp / len(pred_ids)
    rec = tp / len(gt_ids)
    f1 = (2.0 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0

    return {
        "object_precision": round(float(prec), 4),
        "object_recall": round(float(rec), 4),
        "object_f1": round(float(f1), 4),
        "mean_matched_iou": round(float(np.mean(matched_ious)), 4) if matched_ious else 0.0,
        "gt_count": len(gt_ids),
        "pred_count": len(pred_ids),
        "matched_count": tp,
    }


def evaluate_tracking_against_ground_truth(
    pred_points: list[dict],
    gt_tracks: list[dict],
    distance_threshold_px: float = 15.0,
) -> dict:
    """Evaluate predicted trajectories against ground-truth coordinates and track IDs."""
    if not gt_tracks:
        return {
            "ground_truth_available": False,
            "message": "Ground-truth trajectories are unavailable for this dataset; tracking accuracy cannot be established.",
        }

    gt_df = pd.DataFrame(gt_tracks)
    pred_df = pd.DataFrame(pred_points) if pred_points else pd.DataFrame(columns=["frame", "track_id", "centroid_x", "centroid_y"])

    frames = sorted(gt_df["frame"].unique().tolist())
    total_gt = int(len(gt_df))
    total_tp = 0
    total_fp = 0
    total_fn = 0
    id_switches = 0
    last_gt_to_pred: dict[int, int] = {}
    gt_track_matches: dict[int, list[int]] = {}

    for f in frames:
        gt_f = gt_df[gt_df["frame"] == f]
        pred_f = pred_df[pred_df["frame"] == f] if not pred_df.empty else pd.DataFrame()

        if gt_f.empty and pred_f.empty:
            continue
        if pred_f.empty:
            total_fn += len(gt_f)
            continue
        if gt_f.empty:
            total_fp += len(pred_f)
            continue

        gt_xy = gt_f[["centroid_x", "centroid_y"]].to_numpy(dtype=np.float64)
        pred_xy = pred_f[["centroid_x", "centroid_y"]].to_numpy(dtype=np.float64)
        dmat = cdist(gt_xy, pred_xy, metric="euclidean")
        cost = np.where(dmat <= distance_threshold_px, dmat, 1e9)
        rows, cols = linear_sum_assignment(cost)

        matched_gt = 0
        for r, c in zip(rows, cols):
            if dmat[r, c] <= distance_threshold_px:
                matched_gt += 1
                gid = int(gt_f.iloc[r]["track_id"])
                pid = int(pred_f.iloc[c]["track_id"])
                gt_track_matches.setdefault(gid, []).append(pid)
                if gid in last_gt_to_pred and last_gt_to_pred[gid] != pid:
                    id_switches += 1
                last_gt_to_pred[gid] = pid

        total_tp += matched_gt
        total_fn += len(gt_f) - matched_gt
        total_fp += len(pred_f) - matched_gt

    mota = 1.0 - ((total_fn + total_fp + id_switches) / max(1, total_gt))
    precision = total_tp / max(1, total_tp + total_fp)
    recall = total_tp / max(1, total_gt)

    completeness_scores = []
    for gid, grp in gt_df.groupby("track_id"):
        matched_pids = gt_track_matches.get(int(gid), [])
        if not matched_pids:
            completeness_scores.append(0.0)
        else:
            dominant_count = pd.Series(matched_pids).value_counts().iloc[0]
            completeness_scores.append(float(dominant_count) / len(grp))

    return {
        "ground_truth_available": True,
        "distance_threshold_px": distance_threshold_px,
        "total_gt_detections": total_gt,
        "matched_detections": total_tp,
        "false_positives": total_fp,
        "false_negatives": total_fn,
        "id_switches": id_switches,
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "mota": round(float(mota), 4),
        "mean_track_completeness": round(float(np.mean(completeness_scores)), 4)
        if completeness_scores
        else 0.0,
    }


def run_segmentation_benchmark(
    sequence: ImageSequenceData,
    preproc_params: PreprocessingParams,
    methods: list[str] | None = None,
    base_seg_params: SegmentationParams | None = None,
    tracking_params: TrackingParams | None = None,
) -> dict:
    """Compare multiple segmentation baselines on a sequence, recording runtime and accuracy."""
    methods_to_run = methods or ["otsu", "adaptive", "watershed"]
    seg_base = base_seg_params or SegmentationParams()
    trk_params = tracking_params or TrackingParams(
        pixel_size_um=sequence.pixel_size_um,
        frame_interval_s=sequence.frame_interval_s,
    )

    has_gt_masks = sequence.ground_truth_masks is not None
    has_gt_tracks = sequence.ground_truth_tracks is not None

    # Precompute preprocessed frames once for fair segmentation comparison
    t_pre_start = time.perf_counter()
    preprocessed_frames = [
        preprocess_frame(sequence.data[f], preproc_params) for f in range(sequence.num_frames)
    ]
    preproc_ms = (time.perf_counter() - t_pre_start) * 1000.0

    comparisons = []
    for method_name in methods_to_run:
        m_params = SegmentationParams(
            method=method_name,  # type: ignore[arg-type]
            threshold_scale=seg_base.threshold_scale,
            adaptive_block_size=seg_base.adaptive_block_size,
            adaptive_offset=seg_base.adaptive_offset,
            opening_radius=seg_base.opening_radius,
            closing_radius=seg_base.closing_radius,
            min_object_area=seg_base.min_object_area,
            max_hole_area=seg_base.max_hole_area,
            watershed_min_distance=seg_base.watershed_min_distance,
            clear_border=seg_base.clear_border,
        )

        t_start = time.perf_counter()
        all_detections: list[dict] = []
        pred_labels_stack: list[np.ndarray] = []

        for f_idx, pre_res in enumerate(preprocessed_frames):
            seg_res = segment_frame(pre_res.processed, m_params)
            pred_labels_stack.append(seg_res.label_map)
            all_detections.extend(measure_objects_in_frame(seg_res.label_map, pre_res.raw_gray, f_idx))

        seg_det_ms = (time.perf_counter() - t_start) * 1000.0

        t_trk_start = time.perf_counter()
        trk_out = track_objects(all_detections, trk_params)
        trk_ms = (time.perf_counter() - t_trk_start) * 1000.0

        sem_metrics = None
        inst_metrics = None
        if has_gt_masks and sequence.ground_truth_masks is not None:
            gt_stack = sequence.ground_truth_masks
            pred_stack = np.stack(pred_labels_stack, axis=0)
            sem_metrics = compute_semantic_segmentation_metrics(pred_stack > 0, gt_stack > 0)

            per_frame_inst = [
                compute_instance_matching_metrics(pred_labels_stack[f], gt_stack[f])
                for f in range(sequence.num_frames)
            ]
            inst_metrics = {
                "object_precision": round(float(np.mean([r["object_precision"] for r in per_frame_inst])), 4),
                "object_recall": round(float(np.mean([r["object_recall"] for r in per_frame_inst])), 4),
                "object_f1": round(float(np.mean([r["object_f1"] for r in per_frame_inst])), 4),
                "mean_matched_iou": round(float(np.mean([r["mean_matched_iou"] for r in per_frame_inst])), 4),
                "mean_gt_count_per_frame": round(float(np.mean([r["gt_count"] for r in per_frame_inst])), 2),
                "mean_pred_count_per_frame": round(float(np.mean([r["pred_count"] for r in per_frame_inst])), 2),
            }

        trk_eval = (
            evaluate_tracking_against_ground_truth(trk_out.track_points, sequence.ground_truth_tracks or [])
            if has_gt_tracks
            else {
                "ground_truth_available": False,
                "message": "Ground-truth trajectories unavailable; tracking accuracy cannot be established.",
            }
        )

        comparisons.append(
            {
                "method": method_name,
                "preprocessing_time_ms": round(preproc_ms, 2),
                "segmentation_detection_time_ms": round(seg_det_ms, 2),
                "tracking_time_ms": round(trk_ms, 2),
                "total_pipeline_time_ms": round(preproc_ms + seg_det_ms + trk_ms, 2),
                "total_detections": len(all_detections),
                "total_tracks": trk_out.num_tracks,
                "semantic_metrics": sem_metrics,
                "instance_metrics": inst_metrics,
                "tracking_metrics": trk_eval,
            }
        )

    limitations = [
        "Classical intensity thresholding assumes foreground fluorescence exceeds local background; low-SNR probes or severe out-of-focus blur degrade recall.",
        "Watershed separation relies on Euclidean distance maxima (watershed_min_distance); elongated or irregularly lobed nuclei may over-split.",
        "Nearest-neighbor and Crocker-Grier tracking do not explicitly model mitosis/division lineage trees (parent-daughter splitting).",
    ]
    if not has_gt_masks:
        limitations.insert(
            0,
            "No ground-truth segmentation masks are attached to this dataset; quantitative IoU/Dice accuracy cannot be established.",
        )

    return {
        "dataset_name": sequence.source_name,
        "is_synthetic": sequence.is_synthetic,
        "dataset_dimensions": {
            "num_frames": sequence.num_frames,
            "num_channels": sequence.num_channels,
            "height": sequence.height,
            "width": sequence.width,
        },
        "ground_truth_masks_available": has_gt_masks,
        "ground_truth_tracks_available": has_gt_tracks,
        "preprocessing_params": asdict(preproc_params),
        "segmentation_params": asdict(seg_base),
        "tracking_params": asdict(trk_params),
        "comparisons": comparisons,
        "limitations": limitations,
    }
