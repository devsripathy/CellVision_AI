"""End-to-end FastAPI endpoint and CSV export integration tests."""

from __future__ import annotations

import io
import numpy as np
import tifffile
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_dataset_catalog():
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    ds = client.get("/api/v1/datasets")
    assert ds.status_code == 200
    ids = [d["id"] for d in ds.json()["datasets"]]
    assert "synthetic_benchmark" in ids

    prev = client.get("/api/v1/datasets/synthetic_benchmark/preview")
    assert prev.status_code == 200
    assert prev.json()["preview_image_b64"].startswith("data:image/png;base64,")


def test_load_synthetic_session_run_validate_and_exports():
    load_resp = client.post("/api/v1/datasets/load", json={"dataset_id": "synthetic_benchmark", "max_frames": 6})
    assert load_resp.status_code == 200
    body = load_resp.json()
    sid = body["session_id"]
    assert body["metadata"]["num_frames"] == 6
    assert body["total_detections"] > 0
    assert "software_version" in body
    assert "executed_at" in body
    assert "segmentation_ms" in body["stage_timings_ms"]

    # Frame visuals endpoint
    frame_resp = client.get(f"/api/v1/sessions/{sid}/frames/0?colormap=green")
    assert frame_resp.status_code == 200
    fjson = frame_resp.json()
    assert fjson["original_image_b64"].startswith("data:image/png;base64,")
    assert fjson["segmentation_overlay_b64"].startswith("data:image/png;base64,")
    assert fjson["tracking_overlay_b64"].startswith("data:image/png;base64,")

    # Re-run pipeline with nearest_neighbor + otsu
    run_resp = client.post(
        f"/api/v1/sessions/{sid}/run",
        json={
            "preprocessing": {"background_method": "gaussian", "background_radius": 18},
            "segmentation": {"method": "otsu", "min_object_area": 15},
            "tracking": {"method": "nearest_neighbor", "search_range_px": 25.0, "memory_frames": 2},
        },
    )
    assert run_resp.status_code == 200
    assert run_resp.json()["config"]["segmentation"]["method"] == "otsu"

    # Detections & Tracks endpoints
    det_resp = client.get(f"/api/v1/sessions/{sid}/detections")
    assert det_resp.status_code == 200
    assert det_resp.json()["total"] > 0

    trk_resp = client.get(f"/api/v1/sessions/{sid}/tracks")
    assert trk_resp.status_code == 200
    assert trk_resp.json()["num_tracks"] > 0

    # Validation endpoint
    val_resp = client.post(f"/api/v1/sessions/{sid}/validate", json={"methods": ["otsu", "watershed"]})
    assert val_resp.status_code == 200
    assert len(val_resp.json()["comparisons"]) == 2

    # CSV & JSON exports
    for ep in ["detections.csv", "tracks.csv", "track_summaries.csv"]:
        exp = client.get(f"/api/v1/sessions/{sid}/export/{ep}")
        assert exp.status_code == 200
        assert "text/csv" in exp.headers["content-type"]
        assert len(exp.text.splitlines()) >= 2

    rep = client.get(f"/api/v1/sessions/{sid}/export/report.json")
    assert rep.status_code == 200
    assert rep.json()["session_id"] == sid


def test_upload_multipage_tiff_and_invalid_upload():
    stack = np.zeros((4, 64, 64), dtype=np.uint16)
    for t in range(4):
        stack[t, 20:32, 15 + t * 3 : 27 + t * 3] = 2000
    buf = io.BytesIO()
    tifffile.imwrite(buf, stack, imagej=True, metadata={"axes": "TYX"})

    up = client.post(
        "/api/v1/datasets/upload",
        files=[("files", ("test_stack.tif", buf.getvalue(), "image/tiff"))],
        data={"modality": "Test Fluorescence", "pixel_size_um": "0.5", "frame_interval_s": "10.0"},
    )
    assert up.status_code == 200
    up_json = up.json()
    assert up_json["metadata"]["num_frames"] == 4
    assert up_json["analysis"]["units"]["spatial"] == "um"

    bad = client.post(
        "/api/v1/datasets/upload",
        files=[("files", ("broken.tif", b"corrupt_bytes", "image/tiff"))],
    )
    assert bad.status_code == 400
