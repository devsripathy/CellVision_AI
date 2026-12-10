"""Tests for Modules B, C, and D: Preprocessing, Segmentation, and Object Detection."""

from __future__ import annotations

import numpy as np
import pytest

from app.services.detection import detections_to_csv, measure_objects_in_frame
from app.services.preprocessing import PreprocessingParams, preprocess_frame
from app.services.segmentation import SegmentationParams, segment_frame


def _make_touching_nuclei_frame() -> np.ndarray:
    """Create a 128x128 frame with two overlapping bright Gaussian nuclei on uneven background."""
    yy, xx = np.mgrid[0:128, 0:128].astype(np.float64)
    bg = 150.0 + 0.5 * xx
    blob1 = 1200.0 * np.exp(-((xx - 52.0) ** 2 + (yy - 64.0) ** 2) / (2 * 4.8**2))
    blob2 = 1200.0 * np.exp(-((xx - 67.0) ** 2 + (yy - 64.0) ** 2) / (2 * 4.8**2))
    isolated = 950.0 * np.exp(-((xx - 100.0) ** 2 + (yy - 30.0) ** 2) / (2 * 5.0**2))
    img = bg + blob1 + blob2 + isolated
    return img[np.newaxis, :, :].astype(np.float32)


def test_preprocessing_reduces_background_and_logs_clahe_note():
    frame = _make_touching_nuclei_frame()
    params = PreprocessingParams(
        background_method="tophat",
        background_radius=20,
        gaussian_sigma=1.0,
        normalization="percentile",
        apply_clahe=True,
    )
    res = preprocess_frame(frame, params)
    assert res.processed.shape == (128, 128)
    assert res.raw_metrics.estimated_bg_mean > 140.0
    assert any("CLAHE" in note for note in res.scientific_notes)
    assert len(res.applied_steps) >= 4


@pytest.mark.parametrize("method", ["otsu", "adaptive", "watershed"])
def test_segmentation_methods_detect_objects(method: str):
    frame = _make_touching_nuclei_frame()
    pre = preprocess_frame(
        frame,
        PreprocessingParams(background_method="tophat", background_radius=20, gaussian_sigma=1.0),
    )
    seg = segment_frame(
        pre.processed,
        SegmentationParams(
            method=method,  # type: ignore[arg-type]
            min_object_area=20,
            watershed_min_distance=8,
        ),
    )
    assert seg.num_objects >= 2
    if method == "watershed":
        # Watershed should split the two touching nuclei plus detect the isolated one => 3 objects
        assert seg.num_objects == 3


def test_empty_frame_segmentation_and_detection():
    empty = np.zeros((1, 64, 64), dtype=np.uint16)
    pre = preprocess_frame(empty, PreprocessingParams(background_method="none", gaussian_sigma=0.0))
    seg = segment_frame(pre.processed, SegmentationParams(method="watershed"))
    assert seg.num_objects == 0
    dets = measure_objects_in_frame(seg.label_map, pre.raw_gray, frame_index=0)
    assert dets == []
    csv_str = detections_to_csv(dets)
    assert "object_id" in csv_str


def test_object_measurements_use_raw_intensity_and_export_csv():
    frame = _make_touching_nuclei_frame()
    pre = preprocess_frame(frame, PreprocessingParams(background_method="tophat", background_radius=20))
    seg = segment_frame(pre.processed, SegmentationParams(method="watershed", min_object_area=20))
    dets = measure_objects_in_frame(seg.label_map, pre.raw_gray, frame_index=0)
    assert len(dets) == 3
    for d in dets:
        assert d["area_px"] >= 20
        assert d["mean_intensity"] > 200.0  # Measured on raw_gray, not [0,1] normalized image
        assert 0.0 <= d["circularity"] <= 1.0
        assert 0.0 <= d["solidity"] <= 1.0
    csv_text = detections_to_csv(dets)
    lines = csv_text.strip().splitlines()
    assert len(lines) == 4  # header + 3 objects
