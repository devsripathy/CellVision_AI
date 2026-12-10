"""REST API endpoints for CellVision AI computational microscopy pipeline."""

from __future__ import annotations

import json
from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse, Response

from app.core.config import settings
from app.core.exceptions import (
    DatasetNotFoundError,
    ImageIngestionError,
    InvalidParameterError,
)
from app.schemas.pipeline import (
    CTCOfficialEvalRequest,
    CTCVerifyFrameRequest,
    LoadDatasetRequest,
    PipelineRunRequest,
    ValidationRequest,
)
from app.services.ctc_validation import (
    evaluate_ctc_sequence_official,
    get_verification_bundle_zip,
    list_ctc_verification_targets,
    verify_ctc_frame,
)
from app.services.dataset_catalog import (
    list_available_datasets,
    load_catalog_dataset,
    preview_catalog_dataset,
)
from app.services.ingestion import ingest_files
from app.services.preprocessing import PreprocessingParams
from app.services.segmentation import SegmentationParams
from app.services.session_store import AnalysisSession, session_manager
from app.services.tracking import TrackingParams
from app.services.validation import run_segmentation_benchmark

router = APIRouter()


def _serialize_session(session: AnalysisSession) -> dict:
    return {
        "session_id": session.session_id,
        "software_version": settings.app_version,
        "executed_at": session.executed_at,
        "metadata": session.sequence.summary_metadata(),
        "config": {
            "preprocessing": asdict(session.preproc_params),
            "segmentation": asdict(session.seg_params),
            "tracking": asdict(session.tracking_params),
        },
        "runtime_ms": session.last_runtime_ms,
        "stage_timings_ms": session.stage_timings_ms,
        "total_detections": len(session.detections),
        "track_summaries": session.tracking_output.track_summaries,
        "track_points": session.tracking_output.track_points,
        "analysis": session.quantitative_analysis,
    }


@router.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
    }


@router.get("/datasets")
def get_datasets() -> dict:
    return {"datasets": list_available_datasets()}


@router.get("/datasets/{dataset_id}/preview")
def preview_dataset(dataset_id: str) -> dict:
    try:
        return preview_catalog_dataset(dataset_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ImageIngestionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/datasets/load")
def load_dataset(payload: LoadDatasetRequest) -> dict:
    try:
        sequence = load_catalog_dataset(payload.dataset_id, max_frames=payload.max_frames)
        session = session_manager.create_session(sequence)
        return _serialize_session(session)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ImageIngestionError, InvalidParameterError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/datasets/upload")
async def upload_dataset(
    files: Annotated[list[UploadFile], File(...)],
    source_name: Annotated[str | None, Form()] = None,
    modality: Annotated[str, Form()] = "Fluorescence microscopy",
    pixel_size_um: Annotated[float | None, Form()] = None,
    frame_interval_s: Annotated[float | None, Form()] = None,
) -> dict:
    if not files:
        raise HTTPException(status_code=400, detail="No files were uploaded.")
    if pixel_size_um is not None and pixel_size_um <= 0:
        raise HTTPException(status_code=422, detail="pixel_size_um must be > 0.")
    if frame_interval_s is not None and frame_interval_s <= 0:
        raise HTTPException(status_code=422, detail="frame_interval_s must be > 0.")

    file_blobs: list[tuple[str, bytes]] = []
    for upload in files:
        raw = await upload.read()
        file_blobs.append((upload.filename or "uploaded_image.tif", raw))

    try:
        sequence = ingest_files(
            file_blobs,
            source_name=source_name,
            modality=modality,
            pixel_size_um=pixel_size_um,
            frame_interval_s=frame_interval_s,
        )
        session = session_manager.create_session(sequence)
        return _serialize_session(session)
    except (ImageIngestionError, InvalidParameterError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/sessions")
def list_sessions() -> dict:
    return {"sessions": session_manager.list_sessions()}


@router.get("/sessions/{session_id}")
def get_session(session_id: str) -> dict:
    try:
        session = session_manager.get_session(session_id)
        return _serialize_session(session)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/sessions/{session_id}/run")
def run_session_pipeline(session_id: str, payload: PipelineRunRequest) -> dict:
    try:
        session = session_manager.get_session(session_id)
        pre = PreprocessingParams(**payload.preprocessing.model_dump())
        seg = SegmentationParams(**payload.segmentation.model_dump())
        trk = TrackingParams(**payload.tracking.model_dump())
        session_manager.run_pipeline(session, preproc_params=pre, seg_params=seg, tracking_params=trk)
        return _serialize_session(session)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InvalidParameterError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/sessions/{session_id}/frames/{frame_index}")
def get_frame_visuals(
    session_id: str,
    frame_index: int,
    colormap: str = Query(default="gray", pattern="^(gray|green|viridis)$"),
    tail_length: int = Query(default=15, ge=1, le=100),
) -> dict:
    try:
        session = session_manager.get_session(session_id)
        return session_manager.get_frame_visuals(
            session, frame_index=frame_index, colormap=colormap, tail_length=tail_length
        )
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/sessions/{session_id}/detections")
def get_detections(
    session_id: str,
    frame: int | None = Query(default=None, ge=0),
    limit: int = Query(default=500, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
) -> dict:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    rows = session.detections
    if frame is not None:
        rows = [d for d in rows if d["frame"] == frame]
    return {
        "total": len(rows),
        "offset": offset,
        "limit": limit,
        "detections": rows[offset : offset + limit],
    }


@router.get("/sessions/{session_id}/tracks")
def get_tracks(
    session_id: str,
    track_id: int | None = Query(default=None, ge=1),
) -> dict:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    points = session.tracking_output.track_points
    if track_id is not None:
        points = [p for p in points if p["track_id"] == track_id]
    return {
        "units": session.tracking_output.units,
        "num_tracks": session.tracking_output.num_tracks,
        "track_summaries": session.tracking_output.track_summaries,
        "track_points": points,
    }


@router.post("/sessions/{session_id}/validate")
def validate_session(session_id: str, payload: ValidationRequest) -> dict:
    try:
        session = session_manager.get_session(session_id)
        pre = (
            PreprocessingParams(**payload.preprocessing.model_dump())
            if payload.preprocessing is not None
            else session.preproc_params
        )
        seg = (
            SegmentationParams(**payload.segmentation.model_dump())
            if payload.segmentation is not None
            else session.seg_params
        )
        trk = (
            TrackingParams(**payload.tracking.model_dump())
            if payload.tracking is not None
            else session.tracking_params
        )
        return run_segmentation_benchmark(
            session.sequence,
            preproc_params=pre,
            methods=list(payload.methods),
            base_seg_params=seg,
            tracking_params=trk,
        )
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InvalidParameterError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/sessions/{session_id}/export/detections.csv")
def export_detections(session_id: str) -> Response:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    csv_body = session_manager.export_detections_csv(session)
    return Response(
        content=csv_body,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="cellvision_{session_id}_detections.csv"'},
    )


@router.get("/sessions/{session_id}/export/tracks.csv")
def export_tracks(session_id: str) -> Response:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    csv_body = session_manager.export_track_points_csv(session)
    return Response(
        content=csv_body,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="cellvision_{session_id}_tracks.csv"'},
    )


@router.get("/sessions/{session_id}/export/track_summaries.csv")
def export_track_summaries(session_id: str) -> Response:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    csv_body = session_manager.export_track_summaries_csv(session)
    return Response(
        content=csv_body,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="cellvision_{session_id}_track_summaries.csv"'
        },
    )


@router.get("/sessions/{session_id}/export/report.json")
def export_json_report(session_id: str) -> Response:
    try:
        session = session_manager.get_session(session_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    payload = _serialize_session(session)
    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="cellvision_{session_id}_report.json"'},
    )


@router.get("/benchmarks/saved")
def get_saved_benchmarks() -> dict:
    bench_file = settings.results_dir / "benchmark_results.json"
    if not bench_file.exists():
        return {"available": False, "benchmarks": []}
    data = json.loads(bench_file.read_text(encoding="utf-8"))
    return {"available": True, "benchmarks": data}


@router.get("/ctc/available")
def get_ctc_available() -> dict:
    return list_ctc_verification_targets()


@router.post("/ctc/verify-frame")
def verify_ctc_single_frame(payload: CTCVerifyFrameRequest) -> dict:
    try:
        return verify_ctc_frame(
            dataset_name=payload.dataset_name,
            sequence=payload.sequence,
            frame_index=payload.frame_index,
            annotation_tier=payload.annotation_tier,
            method=payload.method,
        )
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ImageIngestionError, InvalidParameterError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/ctc/export/{verification_id}")
def export_ctc_verification_zip(verification_id: str) -> Response:
    try:
        blob = get_verification_bundle_zip(verification_id)
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(
        content=blob,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="ctc_verification_{verification_id}.zip"'
        },
    )


@router.post("/ctc/official-evaluate")
def run_official_ctc_evaluation(payload: CTCOfficialEvalRequest) -> dict:
    try:
        return evaluate_ctc_sequence_official(
            dataset_name=payload.dataset_name,
            sequence=payload.sequence,
            method=payload.method,
        )
    except DatasetNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ImageIngestionError, InvalidParameterError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

