"""Tests for independently verifiable CTC segmentation validation & py-ctcmetrics integration.

Uses deterministic masks with manually calculable expected values to prove
mathematical correctness of TP/FP/FN/TN, IoU, Dice, Precision, Recall,
overlay RGB channels, convention validation, and CTC RES export.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest
import tifffile
from ctc_metrics import evaluate_sequence, validate_sequence
from fastapi.testclient import TestClient

from app.core.exceptions import ImageIngestionError
from app.main import app
from app.services.ctc_validation import (
    compute_verified_binary_metrics,
    render_tp_fp_fn_overlay,
    validate_mask_pair_and_conventions,
)


def test_known_masks_hand_calculated_symmetric():
    """Verify exact TP, FP, FN, TN, IoU, Dice, Precision, Recall on 10x10 masks.

    GT:   rows 2..5, cols 2..5 (4x4 = 16 px)
    Pred: rows 2..5, cols 3..6 (4x4 = 16 px, shifted right by 1 col)
    Overlap (TP): rows 2..5, cols 3..5 = 4x3 = 12 px
    FP: rows 2..5, col 6 = 4 px
    FN: rows 2..5, col 2 = 4 px
    TN: 100 - 12 - 4 - 4 = 80 px
    IoU = 12 / 20 = 0.60
    Dice = 24 / 32 = 0.75
    Precision = 12 / 16 = 0.75
    Recall = 12 / 16 = 0.75
    """
    gt = np.zeros((10, 10), dtype=bool)
    pred = np.zeros((10, 10), dtype=bool)
    gt[2:6, 2:6] = True
    pred[2:6, 3:7] = True

    m = compute_verified_binary_metrics(pred, gt)
    assert m["tp_px"] == 12
    assert m["fp_px"] == 4
    assert m["fn_px"] == 4
    assert m["tn_px"] == 80
    assert m["total_px"] == 100
    assert m["iou"] == pytest.approx(0.60, abs=1e-6)
    assert m["dice"] == pytest.approx(0.75, abs=1e-6)
    assert m["precision"] == pytest.approx(0.75, abs=1e-6)
    assert m["recall"] == pytest.approx(0.75, abs=1e-6)
    assert m["pixel_accuracy"] == pytest.approx(0.92, abs=1e-6)


def test_known_masks_hand_calculated_asymmetric():
    """Asymmetric 10x10 masks with distinct precision vs recall.

    GT:   4x5 rectangle = 20 px
    Pred: 2x7 rectangle intersecting 2x5 of GT = 10 TP, 4 FP, 10 FN, 76 TN
    IoU = 10 / (10 + 4 + 10) = 10 / 24 = 0.416667
    Dice = 20 / (20 + 4 + 10) = 20 / 34 = 0.588235
    Precision = 10 / 14 = 0.714286
    Recall = 10 / 20 = 0.500000
    """
    gt = np.zeros((10, 10), dtype=bool)
    pred = np.zeros((10, 10), dtype=bool)
    gt[1:5, 1:6] = True      # 4x5 = 20 px
    pred[1:3, 1:8] = True    # 2x7 = 14 px (cols 1..5 overlap => 2x5 = 10 TP; cols 6..7 => 4 FP)

    m = compute_verified_binary_metrics(pred, gt)
    assert m["tp_px"] == 10
    assert m["fp_px"] == 4
    assert m["fn_px"] == 10
    assert m["tn_px"] == 76
    assert m["iou"] == pytest.approx(10.0 / 24.0, abs=1e-5)
    assert m["dice"] == pytest.approx(20.0 / 34.0, abs=1e-5)
    assert m["precision"] == pytest.approx(10.0 / 14.0, abs=1e-5)
    assert m["recall"] == pytest.approx(0.5, abs=1e-5)


def test_tp_fp_fn_overlay_color_encoding():
    """Verify TP renders green-dominant, FP red-dominant, and FN cyan/blue-dominant."""
    raw = np.full((8, 8), 100, dtype=np.uint8)
    gt = np.zeros((8, 8), dtype=bool)
    pred = np.zeros((8, 8), dtype=bool)
    gt[1:4, 1:4] = True
    pred[1:4, 2:5] = True

    overlay = render_tp_fp_fn_overlay(raw, pred, gt)
    assert overlay.shape == (8, 8, 3)
    assert overlay.dtype == np.uint8

    # TP pixel (1, 2): Green dominant
    tp_px = overlay[1, 2]
    assert tp_px[1] > tp_px[0] and tp_px[1] > tp_px[2]

    # FP pixel (1, 4): Red dominant
    fp_px = overlay[1, 4]
    assert fp_px[0] > fp_px[1] and fp_px[0] > fp_px[2]

    # FN pixel (1, 1): Cyan (Green + Blue > Red)
    fn_px = overlay[1, 1]
    assert fn_px[2] > fn_px[0] and fn_px[1] > fn_px[0]


def test_convention_validation_rejects_mismatch_and_warns_sparse_gt():
    raw = np.zeros((16, 16), dtype=np.uint8)
    gt_bad_shape = np.zeros((16, 12), dtype=np.uint16)
    pred = np.zeros((16, 16), dtype=np.uint16)

    with pytest.raises(ImageIngestionError, match="Dimension mismatch"):
        validate_mask_pair_and_conventions(raw, gt_bad_shape, pred, "t000.tif", "man_seg000.tif", "GT", "TestDS")

    with pytest.raises(ImageIngestionError, match="Frame mapping mismatch"):
        validate_mask_pair_and_conventions(raw, pred, pred, "t001.tif", "man_seg002.tif", "GT", "TestDS")

    # Sparse GT (1 GT instance vs 5 predicted) triggers explicit coverage warning
    gt_sparse = np.zeros((16, 16), dtype=np.uint16)
    gt_sparse[1:4, 1:4] = 1
    pred_many = np.zeros((16, 16), dtype=np.uint16)
    for k in range(5):
        pred_many[k * 3 : k * 3 + 2, 1:3] = k + 1
    audit = validate_mask_pair_and_conventions(
        raw, gt_sparse, pred_many, "t002.tif", "man_seg002.tif", "GT", "Fluo-N2DH-GOWT1"
    )
    assert audit["all_checks_passed"] is True
    assert len(audit["warnings"]) == 1
    assert "Partial gold-truth coverage alert" in audit["warnings"][0]


def test_official_py_ctcmetrics_known_synthetic_sequence(tmp_path: Path):
    """Verify official py-ctcmetrics DET/SEG/TRA return 1.0 on identical sequence and <1.0 on dropped track."""
    gt_dir = tmp_path / "01_GT"
    (gt_dir / "SEG").mkdir(parents=True)
    (gt_dir / "TRA").mkdir(parents=True)
    res_perfect = tmp_path / "01_RES_perfect"
    res_perfect.mkdir(parents=True)
    res_dropped = tmp_path / "01_RES_dropped"
    res_dropped.mkdir(parents=True)

    for f in range(3):
        mask = np.zeros((32, 32), dtype=np.uint16)
        mask[4:12, 4 + f * 2 : 12 + f * 2] = 1
        mask[18:26, 18:26] = 2
        tifffile.imwrite(str(gt_dir / "SEG" / f"man_seg{f:03d}.tif"), mask)
        tifffile.imwrite(str(gt_dir / "TRA" / f"man_track{f:03d}.tif"), mask)
        tifffile.imwrite(str(res_perfect / f"mask{f:03d}.tif"), mask)

        dropped = mask.copy()
        if f == 2:
            dropped[dropped == 2] = 0  # Drop object 2 on final frame
        tifffile.imwrite(str(res_dropped / f"mask{f:03d}.tif"), dropped)

    (gt_dir / "TRA" / "man_track.txt").write_text("1 0 2 0\n2 0 2 0\n", encoding="utf-8")
    (res_perfect / "res_track.txt").write_text("1 0 2 0\n2 0 2 0\n", encoding="utf-8")
    (res_dropped / "res_track.txt").write_text("1 0 2 0\n2 0 1 0\n", encoding="utf-8")

    assert validate_sequence(str(res_perfect), threads=1)["Valid"] == 1
    perfect_scores = evaluate_sequence(str(res_perfect), str(gt_dir), metrics=["DET", "SEG", "TRA"], threads=1)
    assert perfect_scores["DET"] == pytest.approx(1.0, abs=1e-6)
    assert perfect_scores["SEG"] == pytest.approx(1.0, abs=1e-6)
    assert perfect_scores["TRA"] == pytest.approx(1.0, abs=1e-6)

    assert validate_sequence(str(res_dropped), threads=1)["Valid"] == 1
    dropped_scores = evaluate_sequence(str(res_dropped), str(gt_dir), metrics=["DET", "SEG", "TRA"], threads=1)
    assert 0.5 < dropped_scores["DET"] < 1.0
    assert 0.5 < dropped_scores["SEG"] < 1.0
    assert 0.5 < dropped_scores["TRA"] < 1.0


def test_ctc_api_endpoints_available_and_frame_verify():
    client = TestClient(app)
    avail = client.get("/api/v1/ctc/available")
    assert avail.status_code == 200
    j = avail.json()
    assert j["official_evaluator"]["package"] == "py-ctcmetrics"

    # If CTC Fluo-N2DH-SIM+ is downloaded locally, also verify end-to-end frame verification + ZIP export
    datasets = {d["dataset_name"]: d for d in j["datasets"]}
    if "Fluo-N2DH-SIM+" in datasets:
        resp = client.post(
            "/api/v1/ctc/verify-frame",
            json={
                "dataset_name": "Fluo-N2DH-SIM+",
                "sequence": "01",
                "frame_index": 0,
                "annotation_tier": "GT",
                "method": "otsu",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["validation_audit"]["all_checks_passed"] is True
        assert body["binary_metrics"]["dice"] > 0.7
        assert body["images_b64"]["overlay_tp_fp_fn"].startswith("data:image/png;base64,")

        vid = body["verification_id"]
        zip_resp = client.get(f"/api/v1/ctc/export/{vid}")
        assert zip_resp.status_code == 200
        assert "application/zip" in zip_resp.headers["content-type"]
