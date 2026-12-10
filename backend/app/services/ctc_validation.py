"""Independently verifiable CTC segmentation validation & official py-ctcmetrics integration.

This module enforces strict dataset mapping, pre-metric validation checks,
genuine pixel-level TP/FP/FN overlay rendering, labeled image export, and
clean separation between custom binary metrics and official CTC DET/SEG/TRA scores.
"""

from __future__ import annotations

import csv
import io
import json
import shutil
import tempfile
import uuid
import zipfile
from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import tifffile
from ctc_metrics import evaluate_sequence, validate_sequence
from PIL import Image, ImageDraw, ImageFont

from app.core.config import settings
from app.core.exceptions import DatasetNotFoundError, ImageIngestionError, InvalidParameterError
from app.services.detection import measure_objects_in_frame
from app.services.preprocessing import PreprocessingParams, preprocess_frame
from app.services.segmentation import SegmentationParams, segment_frame
from app.services.tracking import TrackingParams, track_objects
from app.services.validation import compute_instance_matching_metrics
from app.utils.image_io import label_palette, normalize_for_display, rgb_to_png_base64


def _load_font(size: int = 14) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for candidate in ["arial.ttf", "DejaVuSans.ttf", "consola.ttf"]:
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def list_ctc_verification_targets() -> dict[str, Any]:
    """Discover downloaded CTC datasets, sequences, and available GT/ST frames."""
    ctc_root = settings.datasets_dir / "external" / "ctc"
    targets: list[dict[str, Any]] = []
    if ctc_root.exists():
        for ds_dir in sorted(ctc_root.iterdir()):
            if not ds_dir.is_dir():
                continue
            for seq in ["01", "02"]:
                img_dir = ds_dir / seq
                if not img_dir.exists():
                    continue
                raw_tifs = sorted(img_dir.glob("t*.tif"))
                if not raw_tifs:
                    continue

                gt_seg_dir = ds_dir / f"{seq}_GT" / "SEG"
                st_seg_dir = ds_dir / f"{seq}_ST" / "SEG"
                gt_tra_dir = ds_dir / f"{seq}_GT" / "TRA"

                gt_frames = sorted(
                    int("".join(c for c in p.stem if c.isdigit()))
                    for p in gt_seg_dir.glob("man_seg*.tif")
                ) if gt_seg_dir.exists() else []
                st_frames = sorted(
                    int("".join(c for c in p.stem if c.isdigit()))
                    for p in st_seg_dir.glob("man_seg*.tif")
                ) if st_seg_dir.exists() else []

                sample_arr = tifffile.imread(str(raw_tifs[0]))
                targets.append(
                    {
                        "dataset_name": ds_dir.name,
                        "sequence": seq,
                        "num_frames": len(raw_tifs),
                        "dimensions": f"{sample_arr.shape[1]}x{sample_arr.shape[0]}",
                        "dtype": str(sample_arr.dtype),
                        "gt_seg_frames": gt_frames,
                        "st_seg_frames": st_frames,
                        "has_gt_tra": (gt_tra_dir / "man_track.txt").exists(),
                    }
                )

    return {
        "official_evaluator": {
            "package": "py-ctcmetrics",
            "repository": "https://github.com/CellTrackingChallenge/py-ctcmetrics",
            "metrics_supported": ["DET", "SEG", "TRA", "OP_CSB", "OP_CTB"],
            "available": True,
        },
        "datasets": targets,
    }


def resolve_ctc_frame_paths(
    dataset_name: str,
    sequence: str,
    frame_index: int,
    annotation_tier: Literal["GT", "ST"] = "GT",
) -> tuple[Path, Path]:
    """Resolve and verify exact microscopy frame path and matching CTC SEG annotation path."""
    ctc_root = settings.datasets_dir / "external" / "ctc"
    ds_dir = ctc_root / dataset_name
    if not ds_dir.exists():
        raise DatasetNotFoundError(f"CTC dataset '{dataset_name}' not found under {ctc_root}.")

    img_dir = ds_dir / sequence
    if not img_dir.exists():
        raise DatasetNotFoundError(f"Sequence '{sequence}' not found in '{dataset_name}'.")

    # CTC filenames are 3-digit zero-padded (t000.tif) or 4-digit for >999 frames
    img_candidates = [img_dir / f"t{frame_index:03d}.tif", img_dir / f"t{frame_index:04d}.tif"]
    img_path = next((p for p in img_candidates if p.exists()), None)
    if img_path is None:
        raise DatasetNotFoundError(f"Frame {frame_index} (t{frame_index:03d}.tif) not found in {img_dir}.")

    seg_dir = ds_dir / f"{sequence}_{annotation_tier}" / "SEG"
    if not seg_dir.exists():
        raise DatasetNotFoundError(
            f"Annotation directory '{sequence}_{annotation_tier}/SEG' not found in '{dataset_name}'."
        )

    gt_candidates = [seg_dir / f"man_seg{frame_index:03d}.tif", seg_dir / f"man_seg{frame_index:04d}.tif"]
    gt_path = next((p for p in gt_candidates if p.exists()), None)
    if gt_path is None:
        available = [p.name for p in sorted(seg_dir.glob("man_seg*.tif"))[:10]]
        raise DatasetNotFoundError(
            f"Ground-truth annotation 'man_seg{frame_index:03d}.tif' not found in {seg_dir}. "
            f"First available files: {available}"
        )

    return img_path, gt_path


def validate_mask_pair_and_conventions(
    raw_img: np.ndarray,
    gt_labels: np.ndarray,
    pred_labels: np.ndarray,
    img_filename: str,
    gt_filename: str,
    annotation_tier: str,
    dataset_name: str,
) -> dict[str, Any]:
    """Validate dimensions, dtypes, foreground labels, filename mapping, and evaluation conventions."""
    checks: list[dict[str, Any]] = []
    warnings: list[str] = []

    if raw_img.ndim != 2:
        raise ImageIngestionError(f"Expected 2D microscopy image, got shape {raw_img.shape}.")
    if gt_labels.ndim != 2 or pred_labels.ndim != 2:
        raise ImageIngestionError(
            f"Expected 2D label masks, got GT={gt_labels.shape}, Pred={pred_labels.shape}."
        )
    if raw_img.shape != gt_labels.shape or raw_img.shape != pred_labels.shape:
        raise ImageIngestionError(
            f"Dimension mismatch: image={raw_img.shape}, GT={gt_labels.shape}, pred={pred_labels.shape}."
        )
    checks.append(
        {
            "check": "spatial_dimensions_match",
            "passed": True,
            "detail": f"All arrays verified as 2D {raw_img.shape[0]}x{raw_img.shape[1]} (H x W).",
        }
    )

    if np.issubdtype(raw_img.dtype, np.floating) and not np.all(np.isfinite(raw_img)):
        raise ImageIngestionError("Raw image contains NaN or Inf values.")
    if not (np.issubdtype(gt_labels.dtype, np.integer) or gt_labels.dtype == bool):
        raise ImageIngestionError(f"GT mask must have integer/bool labels, got {gt_labels.dtype}.")
    if not (np.issubdtype(pred_labels.dtype, np.integer) or pred_labels.dtype == bool):
        raise ImageIngestionError(f"Predicted mask must have integer/bool labels, got {pred_labels.dtype}.")
    if int(np.min(gt_labels)) < 0 or int(np.min(pred_labels)) < 0:
        raise ImageIngestionError("Mask labels must be non-negative (0 = background, >0 = foreground).")

    checks.append(
        {
            "check": "dtypes_and_nonnegative_labels",
            "passed": True,
            "detail": f"raw={raw_img.dtype}, gt={gt_labels.dtype}, pred={pred_labels.dtype}, min_label>=0.",
        }
    )

    # Verify frame number alignment between image and GT mask filenames
    img_digits = "".join(c for c in Path(img_filename).stem if c.isdigit())
    gt_digits = "".join(c for c in Path(gt_filename).stem if c.isdigit())
    if img_digits and gt_digits and int(img_digits) != int(gt_digits):
        raise ImageIngestionError(
            f"Frame mapping mismatch: image '{img_filename}' (frame {img_digits}) vs GT '{gt_filename}' (frame {gt_digits})."
        )
    checks.append(
        {
            "check": "filename_frame_mapping",
            "passed": True,
            "detail": f"Matched '{img_filename}' <-> '{gt_filename}' (tier={annotation_tier}).",
        }
    )

    gt_unique = [int(v) for v in np.unique(gt_labels)]
    pred_unique = [int(v) for v in np.unique(pred_labels)]
    gt_fg_ids = [v for v in gt_unique if v > 0]
    pred_fg_ids = [v for v in pred_unique if v > 0]

    checks.append(
        {
            "check": "foreground_labels_present",
            "passed": len(gt_fg_ids) > 0,
            "detail": f"Background=0; GT instances={len(gt_fg_ids)} (min/max ID={min(gt_fg_ids) if gt_fg_ids else 0}/{max(gt_fg_ids) if gt_fg_ids else 0}); Predicted instances={len(pred_fg_ids)}.",
        }
    )

    # Detect partial/sparse GT annotations (e.g. CTC Fluo-N2DH-GOWT1 01_GT/SEG only contours a subset of cells!)
    if annotation_tier == "GT" and len(gt_fg_ids) > 0 and len(pred_fg_ids) > len(gt_fg_ids) * 2.5:
        warnings.append(
            f"Partial gold-truth coverage alert: '{gt_filename}' contains {len(gt_fg_ids)} manually contoured GT instance(s) while the pipeline detected {len(pred_fg_ids)} candidate objects in the field of view. In real CTC datasets (such as {dataset_name}), 01_GT/SEG often annotates only selected cells; unannotated real cells appear as false positives in pixel-wise Dice/Precision. Compare against exhaustive 01_ST/SEG (Silver Truth) or official CTC SEG (instance-matched Jaccard)."
        )

    return {
        "all_checks_passed": all(c["passed"] for c in checks),
        "checks": checks,
        "warnings": warnings,
        "conventions": {
            "background_label": 0,
            "foreground_rule": "binary_mask = (label_map > 0)",
            "gt_instance_count": len(gt_fg_ids),
            "pred_instance_count": len(pred_fg_ids),
            "metric_definitions": {
                "IoU": "TP / (TP + FP + FN)",
                "Dice": "2 * TP / (2 * TP + FP + FN)",
                "Precision": "TP / (TP + FP)",
                "Recall": "TP / (TP + FN)",
            },
        },
    }


def compute_verified_binary_metrics(pred_mask: np.ndarray, gt_mask: np.ndarray) -> dict[str, Any]:
    """Compute exact pixel confusion matrix and Dice, IoU, Precision, Recall directly from binary masks."""
    pred = np.asarray(pred_mask, dtype=bool)
    gt = np.asarray(gt_mask, dtype=bool)
    if pred.shape != gt.shape:
        raise ImageIngestionError(f"Binary mask shape mismatch: pred={pred.shape} vs gt={gt.shape}.")

    tp = int(np.sum(pred & gt))
    fp = int(np.sum(pred & ~gt))
    fn = int(np.sum(~pred & gt))
    tn = int(np.sum(~pred & ~gt))
    total = int(pred.size)
    assert tp + fp + fn + tn == total

    union = tp + fp + fn
    iou = (tp / union) if union > 0 else 1.0
    dice = ((2.0 * tp) / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 1.0
    precision = (tp / (tp + fp)) if (tp + fp) > 0 else (1.0 if tp == 0 and fn == 0 else 0.0)
    recall = (tp / (tp + fn)) if (tp + fn) > 0 else (1.0 if tp == 0 and fp == 0 else 0.0)
    pixel_accuracy = (tp + tn) / max(1, total)

    return {
        "tp_px": tp,
        "fp_px": fp,
        "fn_px": fn,
        "tn_px": tn,
        "total_px": total,
        "gt_foreground_px": tp + fn,
        "pred_foreground_px": tp + fp,
        "iou": round(float(iou), 6),
        "dice": round(float(dice), 6),
        "precision": round(float(precision), 6),
        "recall": round(float(recall), 6),
        "pixel_accuracy": round(float(pixel_accuracy), 6),
    }


def render_tp_fp_fn_overlay(
    raw_gray: np.ndarray,
    pred_mask: np.ndarray,
    gt_mask: np.ndarray,
) -> np.ndarray:
    """Render an RGB overlay distinguishing TP (Green), FP (Red), and FN (Cyan) over raw microscopy."""
    base_u8 = normalize_for_display(raw_gray)
    # Darken background slightly so TP/FP/FN regions stand out unmistakably
    bg = (base_u8.astype(np.float32) * 0.55)[..., None]
    rgb = np.repeat(bg, 3, axis=-1)

    pred = np.asarray(pred_mask, dtype=bool)
    gt = np.asarray(gt_mask, dtype=bool)
    tp = pred & gt
    fp = pred & ~gt
    fn = ~pred & gt

    # Blend with raw intensity so nuclear texture remains visible while maintaining crisp semantic hues
    raw_f = base_u8.astype(np.float32)
    tp_color = np.array([34.0, 211.0, 94.0], dtype=np.float32)   # Emerald Green
    fp_color = np.array([239.0, 68.0, 68.0], dtype=np.float32)   # Red
    fn_color = np.array([34.0, 211.0, 238.0], dtype=np.float32)  # Cyan

    if np.any(tp):
        rgb[tp] = 0.25 * raw_f[tp, None] + 0.75 * tp_color
    if np.any(fp):
        rgb[fp] = 0.20 * raw_f[fp, None] + 0.80 * fp_color
    if np.any(fn):
        rgb[fn] = 0.20 * raw_f[fn, None] + 0.80 * fn_color

    return np.clip(rgb, 0, 255).astype(np.uint8)


def _render_mask_rgb(label_map: np.ndarray) -> np.ndarray:
    labels = np.asarray(label_map, dtype=np.int32)
    max_lbl = int(labels.max()) if labels.size > 0 else 0
    rgb = np.zeros((*labels.shape, 3), dtype=np.uint8)
    if max_lbl > 0:
        pal = label_palette(max_lbl)
        rgb = pal[labels]
    return rgb


def _add_label_banner(
    rgb_image: np.ndarray,
    title_line: str,
    detail_line: str,
    legend_items: list[tuple[str, tuple[int, int, int]]] | None = None,
) -> np.ndarray:
    """Attach a crisp dark header banner with dataset, sequence, frame, and method labels."""
    h, w, _ = rgb_image.shape
    banner_h = 54
    canvas = Image.new("RGB", (w, h + banner_h), color=(15, 23, 42))
    canvas.paste(Image.fromarray(rgb_image, mode="RGB"), (0, banner_h))
    draw = ImageDraw.Draw(canvas)
    font_b = _load_font(13)
    font_s = _load_font(11)

    draw.text((10, 6), title_line, fill=(241, 245, 249), font=font_b)
    draw.text((10, 26), detail_line, fill=(148, 163, 184), font=font_s)

    if legend_items:
        x_cursor = max(10, w - 330)
        for text, col in legend_items:
            draw.rectangle([x_cursor, 28, x_cursor + 11, 39], fill=col)
            draw.text((x_cursor + 15, 26), text, fill=(226, 232, 240), font=font_s)
            x_cursor += 108

    draw.line([(0, banner_h - 1), (w, banner_h - 1)], fill=(51, 65, 85), width=1)
    return np.asarray(canvas, dtype=np.uint8)


def _create_panel_png_bytes(
    orig_labeled: np.ndarray,
    gt_labeled: np.ndarray,
    pred_labeled: np.ndarray,
    overlay_labeled: np.ndarray,
    header_text: str,
    metrics: dict[str, Any],
) -> bytes:
    fig, axes = plt.subplots(2, 2, figsize=(11, 10.5), dpi=140, facecolor="#020617")
    panels = [
        (axes[0, 0], orig_labeled, "1. Original Microscopy Frame"),
        (axes[0, 1], gt_labeled, "2. Ground-Truth Annotation Mask"),
        (axes[1, 0], pred_labeled, "3. Predicted Segmentation Mask"),
        (axes[1, 1], overlay_labeled, "4. TP / FP / FN Comparison Overlay"),
    ]
    for ax, img, title in panels:
        ax.imshow(img)
        ax.set_title(title, color="#f8fafc", fontsize=10, fontweight="bold", pad=6)
        ax.axis("off")

    footer = (
        f"IoU={metrics['iou']:.4f} | Dice={metrics['dice']:.4f} | "
        f"Precision={metrics['precision']:.4f} | Recall={metrics['recall']:.4f} | "
        f"TP={metrics['tp_px']} px, FP={metrics['fp_px']} px, FN={metrics['fn_px']} px"
    )
    fig.suptitle(header_text, color="#38bdf8", fontsize=11, fontweight="bold", y=0.98)
    fig.text(0.5, 0.015, footer, ha="center", color="#e2e8f0", fontsize=9.5, family="monospace")
    plt.tight_layout(rect=[0, 0.03, 1, 0.95])
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=140, facecolor="#020617")
    plt.close(fig)
    return buf.getvalue()


def _encode_png_bytes(rgb_arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rgb_arr, mode="RGB").save(buf, format="PNG")
    return buf.getvalue()


def _encode_tiff_bytes(arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    tifffile.imwrite(buf, arr)
    return buf.getvalue()


# In-memory store for recent single-frame verification bundles so UI can export ZIPs seamlessly
_VERIFICATION_BUNDLES: dict[str, bytes] = {}


def get_verification_bundle_zip(verification_id: str) -> bytes:
    if verification_id not in _VERIFICATION_BUNDLES:
        raise DatasetNotFoundError(f"Verification bundle '{verification_id}' not found.")
    return _VERIFICATION_BUNDLES[verification_id]


def verify_ctc_frame(
    dataset_name: str,
    sequence: str = "01",
    frame_index: int = 0,
    annotation_tier: Literal["GT", "ST"] = "GT",
    method: Literal["otsu", "adaptive", "watershed"] = "otsu",
    preproc_params: PreprocessingParams | None = None,
    seg_params: SegmentationParams | None = None,
    output_dir: Path | None = None,
) -> dict[str, Any]:
    """Run independently verifiable single-frame CTC validation and build separate files + ZIP bundle."""
    img_path, gt_path = resolve_ctc_frame_paths(dataset_name, sequence, frame_index, annotation_tier)

    raw_img = tifffile.imread(str(img_path))
    gt_labels = tifffile.imread(str(gt_path))

    pre = preproc_params or PreprocessingParams(
        background_method="tophat",
        background_radius=45 if raw_img.shape[0] >= 800 else 35,
        gaussian_sigma=1.2,
    )
    seg_p = seg_params or SegmentationParams(
        method=method,
        threshold_scale=0.85 if dataset_name == "Fluo-N2DH-SIM+" else 0.70,
        adaptive_block_size=85 if raw_img.shape[0] >= 800 else 75,
        adaptive_offset=-0.015,
        min_object_area=150 if raw_img.shape[0] >= 800 else 120,
        watershed_min_distance=18,
    )
    seg_p.method = method

    pre_res = preprocess_frame(raw_img[np.newaxis, :, :], pre)
    seg_res = segment_frame(pre_res.processed, seg_p)
    pred_labels = seg_res.label_map

    validation_audit = validate_mask_pair_and_conventions(
        raw_img=raw_img,
        gt_labels=gt_labels,
        pred_labels=pred_labels,
        img_filename=img_path.name,
        gt_filename=gt_path.name,
        annotation_tier=annotation_tier,
        dataset_name=dataset_name,
    )

    gt_binary = gt_labels > 0
    pred_binary = pred_labels > 0
    binary_metrics = compute_verified_binary_metrics(pred_binary, gt_binary)
    instance_metrics = compute_instance_matching_metrics(pred_labels, gt_labels)

    # Render labeled images
    orig_u8 = normalize_for_display(raw_img)
    orig_rgb = np.stack([orig_u8, orig_u8, orig_u8], axis=-1)
    gt_rgb = _render_mask_rgb(gt_labels)
    pred_rgb = _render_mask_rgb(pred_labels)
    overlay_rgb = render_tp_fp_fn_overlay(raw_img, pred_binary, gt_binary)

    tag = f"{dataset_name} | Seq {sequence} | Frame {frame_index:03d} ({img_path.name}) | Method: {method.upper()}"
    orig_labeled = _add_label_banner(orig_rgb, tag, f"Original Microscopy Frame | dtype={raw_img.dtype}, {raw_img.shape[1]}x{raw_img.shape[0]}")
    gt_labeled = _add_label_banner(
        gt_rgb,
        tag,
        f"Ground Truth ({annotation_tier}/SEG: {gt_path.name}) | {validation_audit['conventions']['gt_instance_count']} instances",
    )
    pred_labeled = _add_label_banner(
        pred_rgb,
        tag,
        f"Predicted Mask ({method}) | {validation_audit['conventions']['pred_instance_count']} instances",
    )
    overlay_labeled = _add_label_banner(
        overlay_rgb,
        tag,
        f"IoU={binary_metrics['iou']:.4f} | Dice={binary_metrics['dice']:.4f}",
        legend_items=[
            ("TP (Match)", (34, 211, 94)),
            ("FP (Extra)", (239, 68, 68)),
            ("FN (Missed)", (34, 211, 238)),
        ],
    )

    panel_bytes = _create_panel_png_bytes(
        orig_labeled, gt_labeled, pred_labeled, overlay_labeled, tag, binary_metrics
    )

    result_payload: dict[str, Any] = {
        "verification_id": uuid.uuid4().hex[:10],
        "dataset": dataset_name,
        "sequence": sequence,
        "frame_index": frame_index,
        "annotation_tier": annotation_tier,
        "segmentation_method": method,
        "input_files": {
            "microscopy_frame": str(img_path),
            "ground_truth_mask": str(gt_path),
        },
        "parameters": {
            "preprocessing": asdict(pre),
            "segmentation": asdict(seg_p),
        },
        "validation_audit": validation_audit,
        "binary_metrics": binary_metrics,
        "instance_metrics": instance_metrics,
        "metric_scope_note": (
            "binary_metrics and instance_metrics are computed directly from the binary/instance masks "
            "using standard pixel confusion matrix definitions — these are NOT official CTC DET/SEG/TRA scores."
        ),
    }

    # Build ZIP bundle in memory and optionally write separate files to disk
    files_map: dict[str, bytes] = {
        "original_image.tif": _encode_tiff_bytes(raw_img),
        "ground_truth_mask.tif": _encode_tiff_bytes(gt_labels.astype(np.uint16)),
        "predicted_mask.tif": _encode_tiff_bytes(pred_labels.astype(np.uint16)),
        "original_image_labeled.png": _encode_png_bytes(orig_labeled),
        "ground_truth_mask_labeled.png": _encode_png_bytes(gt_labeled),
        "predicted_mask_labeled.png": _encode_png_bytes(pred_labeled),
        "overlay_tp_fp_fn.png": _encode_png_bytes(overlay_labeled),
        "validation_panel.png": panel_bytes,
        "validation_metrics.json": json.dumps(result_payload, indent=2).encode("utf-8"),
    }

    csv_buf = io.StringIO()
    flat_row = {
        "dataset": dataset_name,
        "sequence": sequence,
        "frame_index": frame_index,
        "annotation_tier": annotation_tier,
        "method": method,
        **binary_metrics,
        **instance_metrics,
    }
    writer = csv.DictWriter(csv_buf, fieldnames=list(flat_row.keys()))
    writer.writeheader()
    writer.writerow(flat_row)
    files_map["validation_metrics.csv"] = csv_buf.getvalue().encode("utf-8")

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fname, blob in files_map.items():
            zf.writestr(fname, blob)
    _VERIFICATION_BUNDLES[result_payload["verification_id"]] = zip_buf.getvalue()

    if output_dir is not None:
        output_dir.mkdir(parents=True, exist_ok=True)
        for fname, blob in files_map.items():
            (output_dir / fname).write_bytes(blob)

    result_payload["images_b64"] = {
        "original": rgb_to_png_base64(orig_labeled),
        "ground_truth": rgb_to_png_base64(gt_labeled),
        "predicted": rgb_to_png_base64(pred_labeled),
        "overlay_tp_fp_fn": rgb_to_png_base64(overlay_labeled),
    }
    return result_payload


def _write_ctc_res_from_pipeline(
    seq_dir: Path,
    res_dir: Path,
    preproc: PreprocessingParams,
    seg_params: SegmentationParams,
    trk_params: TrackingParams,
) -> dict[str, Any]:
    """Run CellVision AI pipeline on a full CTC sequence and export CTC-compliant RES masks + res_track.txt."""
    raw_files = sorted(seq_dir.glob("t*.tif"))
    if not raw_files:
        raise DatasetNotFoundError(f"No frames found in {seq_dir}")

    res_dir.mkdir(parents=True, exist_ok=True)
    num_frames = len(raw_files)

    import gc

    frame_labels: list[np.ndarray] = []
    detections: list[dict] = []

    for f_idx, tif_path in enumerate(raw_files):
        raw = tifffile.imread(str(tif_path))
        pre_res = preprocess_frame(raw[np.newaxis, :, :], preproc)
        seg_res = segment_frame(pre_res.processed, seg_params)
        frame_labels.append(seg_res.label_map.astype(np.uint16))
        detections.extend(measure_objects_in_frame(seg_res.label_map, pre_res.raw_gray, f_idx))
        del raw, pre_res, seg_res
    gc.collect()

    trk_out = track_objects(detections, trk_params)

    # Convert CellVision tracks (which may skip missing frames) into gap-free CTC tracklets
    # linked by parent_id so every CTC ID L is contiguous in frames [B..E].
    by_track: dict[int, list[dict]] = {}
    for pt in trk_out.track_points:
        by_track.setdefault(int(pt["track_id"]), []).append(pt)

    next_ctc_id = 1
    ctc_tracks_rows: list[tuple[int, int, int, int]] = []
    frame_obj_to_ctc_id: dict[tuple[int, int], int] = {}

    for _, pts in sorted(by_track.items()):
        pts.sort(key=lambda r: int(r["frame"]))
        prev_segment_id = 0
        segment: list[dict] = []
        for pt in pts:
            if not segment or int(pt["frame"]) == int(segment[-1]["frame"]) + 1:
                segment.append(pt)
            else:
                ctc_id = next_ctc_id
                next_ctc_id += 1
                b_f = int(segment[0]["frame"])
                e_f = int(segment[-1]["frame"])
                ctc_tracks_rows.append((ctc_id, b_f, e_f, prev_segment_id))
                for s_pt in segment:
                    frame_obj_to_ctc_id[(int(s_pt["frame"]), int(s_pt["object_id"]))] = ctc_id
                prev_segment_id = ctc_id
                segment = [pt]

        if segment:
            ctc_id = next_ctc_id
            next_ctc_id += 1
            b_f = int(segment[0]["frame"])
            e_f = int(segment[-1]["frame"])
            ctc_tracks_rows.append((ctc_id, b_f, e_f, prev_segment_id))
            for s_pt in segment:
                frame_obj_to_ctc_id[(int(s_pt["frame"]), int(s_pt["object_id"]))] = ctc_id

    for f_idx in range(num_frames):
        lbl_map = frame_labels[f_idx]
        out_mask = np.zeros(lbl_map.shape, dtype=np.uint16)
        max_oid = int(lbl_map.max())
        if max_oid > 0:
            lut = np.zeros(max_oid + 1, dtype=np.uint16)
            for oid in range(1, max_oid + 1):
                lut[oid] = frame_obj_to_ctc_id.get((f_idx, oid), 0)
            out_mask = lut[lbl_map]
        tifffile.imwrite(str(res_dir / f"mask{f_idx:03d}.tif"), out_mask)

    with open(res_dir / "res_track.txt", "w", encoding="utf-8") as fh:
        for cid, b_f, e_f, pid in ctc_tracks_rows:
            fh.write(f"{cid} {b_f} {e_f} {pid}\n")

    return {
        "num_frames": num_frames,
        "num_detections": len(detections),
        "num_ctc_tracklets": len(ctc_tracks_rows),
    }


def evaluate_ctc_sequence_official(
    dataset_name: str,
    sequence: str = "01",
    method: Literal["otsu", "adaptive", "watershed"] = "otsu",
    preproc_params: PreprocessingParams | None = None,
    seg_params: SegmentationParams | None = None,
    trk_params: TrackingParams | None = None,
) -> dict[str, Any]:
    """Run official py-ctcmetrics (DET, SEG, TRA, OP_CSB, OP_CTB) on a full CTC sequence."""
    ctc_root = settings.datasets_dir / "external" / "ctc"
    ds_dir = ctc_root / dataset_name
    seq_dir = ds_dir / sequence
    gt_dir = ds_dir / f"{sequence}_GT"
    if not seq_dir.exists() or not gt_dir.exists():
        raise DatasetNotFoundError(f"CTC sequence '{dataset_name}/{sequence}' or '{sequence}_GT' not found.")

    raw0 = tifffile.imread(str(sorted(seq_dir.glob("t*.tif"))[0]))
    pre = preproc_params or PreprocessingParams(
        background_method="tophat",
        background_radius=55 if raw0.shape[0] >= 800 else 40,
        gaussian_sigma=1.5 if raw0.shape[0] >= 800 else 1.2,
    )
    seg_p = seg_params or SegmentationParams(
        method=method,
        threshold_scale=0.65 if dataset_name == "Fluo-N2DH-GOWT1" else 0.85,
        adaptive_block_size=85 if raw0.shape[0] >= 800 else 75,
        adaptive_offset=-0.015,
        min_object_area=180 if raw0.shape[0] >= 800 else 120,
        watershed_min_distance=20 if raw0.shape[0] >= 800 else 18,
    )
    seg_p.method = method
    trk = trk_params or TrackingParams(
        method="trackpy",
        search_range_px=40.0 if raw0.shape[0] >= 800 else 35.0,
        memory_frames=2,
        min_track_length=1,
    )

    tmp_dir = Path(tempfile.mkdtemp(prefix="cellvision_ctc_res_"))
    try:
        res_stats = _write_ctc_res_from_pipeline(seq_dir, tmp_dir, pre, seg_p, trk)
        val = validate_sequence(str(tmp_dir), threads=1)
        if not val.get("Valid", False):
            raise InvalidParameterError(f"Generated CTC RES directory failed py-ctcmetrics format validation: {val}")

        metrics_res = evaluate_sequence(
            str(tmp_dir),
            str(gt_dir),
            metrics=["DET", "SEG", "TRA", "OP_CSB", "OP_CTB"],
            threads=1,
        )
        clean_scores = {
            k: (
                int(v)
                if isinstance(v, (int, np.integer))
                else (round(float(v), 6) if isinstance(v, (float, np.floating)) else v)
            )
            for k, v in metrics_res.items()
        }
        return {
            "evaluator": "py-ctcmetrics (official CellTrackingChallenge/py-ctcmetrics)",
            "dataset": dataset_name,
            "sequence": sequence,
            "method": method,
            "gt_directory": str(gt_dir),
            "format_valid": bool(val.get("Valid", False)),
            "pipeline_stats": res_stats,
            "official_ctc_metrics": clean_scores,
        }
    finally:
        import gc
        shutil.rmtree(tmp_dir, ignore_errors=True)
        gc.collect()
