"""Tests for Modules E, F, and Research Validation."""

from __future__ import annotations

import pytest

from app.services.analysis import compute_quantitative_analysis
from app.services.dataset_catalog import generate_synthetic_fluorescence_sequence
from app.services.preprocessing import PreprocessingParams
from app.services.segmentation import SegmentationParams
from app.services.tracking import TrackingParams, track_objects, track_summaries_to_csv, tracks_to_csv
from app.services.validation import (
    compute_semantic_segmentation_metrics,
    evaluate_tracking_against_ground_truth,
    run_segmentation_benchmark,
)


@pytest.mark.parametrize("method", ["trackpy", "nearest_neighbor"])
def test_tracking_bridges_gaps_without_inventing_observations(method: str):
    # Object 1 moves right at +5 px/frame and disappears on frame 2, reappearing on frame 3
    detections = [
        {"frame": 0, "object_id": 1, "centroid_x": 10.0, "centroid_y": 20.0, "area_px": 50.0, "mean_intensity": 500.0},
        {"frame": 1, "object_id": 1, "centroid_x": 15.0, "centroid_y": 20.0, "area_px": 50.0, "mean_intensity": 500.0},
        # frame 2 intentionally missing!
        {"frame": 3, "object_id": 1, "centroid_x": 25.0, "centroid_y": 20.0, "area_px": 50.0, "mean_intensity": 500.0},
        {"frame": 4, "object_id": 1, "centroid_x": 30.0, "centroid_y": 20.0, "area_px": 50.0, "mean_intensity": 500.0},
    ]
    out = track_objects(
        detections,
        TrackingParams(method=method, search_range_px=15.0, memory_frames=2, min_track_length=2),  # type: ignore[arg-type]
    )
    assert out.num_tracks == 1
    assert len(out.track_points) == 4  # Must NOT invent a 5th point for missing frame 2!
    assert [p["frame"] for p in out.track_points] == [0, 1, 3, 4]
    summary = out.track_summaries[0]
    assert summary["observed_frames"] == 4
    assert summary["span_frames"] == 5
    assert summary["missing_frames"] == 1
    assert summary["total_distance_px"] == pytest.approx(20.0, abs=0.1)
    assert out.units["spatial"] == "pixels"
    assert out.units["temporal"] == "frames"
    assert summary["total_distance_um"] is None

    assert "track_id" in tracks_to_csv(out.track_points)
    assert "confinement_ratio" in track_summaries_to_csv(out.track_summaries)


def test_calibrated_units_when_metadata_provided():
    detections = [
        {"frame": 0, "object_id": 1, "centroid_x": 0.0, "centroid_y": 0.0, "area_px": 30.0, "mean_intensity": 100.0},
        {"frame": 1, "object_id": 1, "centroid_x": 10.0, "centroid_y": 0.0, "area_px": 30.0, "mean_intensity": 100.0},
    ]
    out = track_objects(
        detections,
        TrackingParams(pixel_size_um=0.5, frame_interval_s=2.0, min_track_length=2),
    )
    assert out.units["spatial"] == "um"
    assert out.units["temporal"] == "seconds"
    assert out.track_summaries[0]["total_distance_um"] == pytest.approx(5.0, abs=1e-4)
    assert out.track_summaries[0]["mean_speed_um_per_s"] == pytest.approx(2.5, abs=1e-4)


def test_validation_and_benchmark_on_synthetic_dataset():
    seq = generate_synthetic_fluorescence_sequence(num_frames=8, height=160, width=160, num_objects=6, seed=7)
    bench = run_segmentation_benchmark(
        seq,
        preproc_params=PreprocessingParams(background_method="tophat", background_radius=18),
        methods=["otsu", "watershed"],
        base_seg_params=SegmentationParams(min_object_area=15, watershed_min_distance=7),
        tracking_params=TrackingParams(search_range_px=20.0, memory_frames=2),
    )
    assert len(bench["comparisons"]) == 2
    for comp in bench["comparisons"]:
        assert comp["semantic_metrics"]["iou"] > 0.55
        assert comp["semantic_metrics"]["dice"] > 0.70
        assert comp["instance_metrics"]["object_f1"] > 0.70
        assert comp["tracking_metrics"]["ground_truth_available"] is True
        assert comp["tracking_metrics"]["mota"] > 0.65


def test_missing_ground_truth_reports_honestly():
    res = evaluate_tracking_against_ground_truth(pred_points=[], gt_tracks=[])
    assert res["ground_truth_available"] is False
    assert "cannot be established" in res["message"]

    perfect = compute_semantic_segmentation_metrics(
        [[1, 0], [0, 1]],
        [[1, 0], [0, 1]],
    )
    assert perfect["iou"] == 1.0
    assert perfect["dice"] == 1.0


def test_quantitative_analysis_msd_and_series():
    detections = [
        {"frame": f, "object_id": 1, "centroid_x": float(f * 3), "centroid_y": 10.0, "area_px": 40.0, "mean_intensity": 300.0}
        for f in range(6)
    ]
    trk = track_objects(detections, TrackingParams(search_range_px=10.0))
    qa = compute_quantitative_analysis(6, detections, trk)
    assert len(qa["frame_series"]) == 6
    assert qa["summary"]["total_tracks"] == 1
    assert qa["msd_curve"][0]["lag_frames"] == 1
    assert qa["msd_curve"][0]["msd_px2"] == pytest.approx(9.0, abs=1e-3)
