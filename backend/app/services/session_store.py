"""In-memory session store orchestrating pipeline execution across modules A-F."""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field

import numpy as np

from app.core.exceptions import DatasetNotFoundError
from app.services.analysis import compute_quantitative_analysis
from app.services.detection import detections_to_csv, measure_objects_in_frame
from app.services.ingestion import ImageSequenceData
from app.services.preprocessing import PreprocessedFrameResult, PreprocessingParams, preprocess_frame
from app.services.segmentation import SegmentationParams, SegmentationResult, segment_frame
from app.services.tracking import (
    TrackingOutput,
    TrackingParams,
    track_objects,
    track_summaries_to_csv,
    tracks_to_csv,
)
from app.utils.image_io import (
    gray_to_png_base64,
    render_segmentation_overlay,
    render_tracking_overlay,
    rgb_to_png_base64,
)


from datetime import datetime, timezone


@dataclass
class AnalysisSession:
    """Holds an ingested image sequence and its latest computed scientific outputs."""

    session_id: str
    sequence: ImageSequenceData
    preproc_params: PreprocessingParams = field(default_factory=PreprocessingParams)
    seg_params: SegmentationParams = field(default_factory=SegmentationParams)
    tracking_params: TrackingParams = field(default_factory=TrackingParams)
    preprocessed_frames: list[PreprocessedFrameResult] = field(default_factory=list)
    segmentation_results: list[SegmentationResult] = field(default_factory=list)
    detections: list[dict] = field(default_factory=list)
    tracking_output: TrackingOutput = field(default_factory=TrackingOutput)
    quantitative_analysis: dict = field(default_factory=dict)
    last_runtime_ms: float = 0.0
    stage_timings_ms: dict[str, float] = field(default_factory=dict)
    executed_at: str = ""


class SessionManager:
    """Thread-safe manager for active CellVision AI analysis sessions."""

    def __init__(self) -> None:
        self._sessions: dict[str, AnalysisSession] = {}
        self._lock = threading.Lock()

    def create_session(self, sequence: ImageSequenceData) -> AnalysisSession:
        session_id = uuid.uuid4().hex[:12]
        trk_params = TrackingParams(
            pixel_size_um=sequence.pixel_size_um,
            frame_interval_s=sequence.frame_interval_s,
        )
        session = AnalysisSession(
            session_id=session_id,
            sequence=sequence,
            tracking_params=trk_params,
        )
        self.run_pipeline(session)
        with self._lock:
            self._sessions[session_id] = session
        return session

    def get_session(self, session_id: str) -> AnalysisSession:
        with self._lock:
            session = self._sessions.get(session_id)
        if session is None:
            raise DatasetNotFoundError(f"Session '{session_id}' not found. Load or upload a dataset first.")
        return session

    def list_sessions(self) -> list[dict]:
        with self._lock:
            return [
                {
                    "session_id": sid,
                    "source_name": sess.sequence.source_name,
                    "num_frames": sess.sequence.num_frames,
                    "total_detections": len(sess.detections),
                    "total_tracks": sess.tracking_output.num_tracks,
                }
                for sid, sess in self._sessions.items()
            ]

    def run_pipeline(
        self,
        session: AnalysisSession,
        preproc_params: PreprocessingParams | None = None,
        seg_params: SegmentationParams | None = None,
        tracking_params: TrackingParams | None = None,
    ) -> AnalysisSession:
        """Execute Modules B -> C -> D -> E -> F deterministically on the sequence."""
        t0 = time.perf_counter()
        if preproc_params is not None:
            preproc_params.validate()
            session.preproc_params = preproc_params
        if seg_params is not None:
            seg_params.validate()
            session.seg_params = seg_params
        if tracking_params is not None:
            tracking_params.validate()
            session.tracking_params = tracking_params

        seq = session.sequence
        pre_results: list[PreprocessedFrameResult] = []
        seg_results: list[SegmentationResult] = []
        all_detections: list[dict] = []

        pre_ms = 0.0
        seg_ms = 0.0
        det_ms = 0.0

        for f_idx in range(seq.num_frames):
            tp0 = time.perf_counter()
            pre_res = preprocess_frame(seq.data[f_idx], session.preproc_params)
            pre_ms += (time.perf_counter() - tp0) * 1000.0

            ts0 = time.perf_counter()
            seg_res = segment_frame(pre_res.processed, session.seg_params)
            seg_ms += (time.perf_counter() - ts0) * 1000.0

            td0 = time.perf_counter()
            dets = measure_objects_in_frame(seg_res.label_map, pre_res.raw_gray, f_idx)
            det_ms += (time.perf_counter() - td0) * 1000.0

            pre_results.append(pre_res)
            seg_results.append(seg_res)
            all_detections.extend(dets)

        tt0 = time.perf_counter()
        trk_out = track_objects(all_detections, session.tracking_params)
        trk_ms = (time.perf_counter() - tt0) * 1000.0

        ta0 = time.perf_counter()
        quant = compute_quantitative_analysis(seq.num_frames, all_detections, trk_out)
        ana_ms = (time.perf_counter() - ta0) * 1000.0

        session.preprocessed_frames = pre_results
        session.segmentation_results = seg_results
        session.detections = all_detections
        session.tracking_output = trk_out
        session.quantitative_analysis = quant
        session.last_runtime_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        session.stage_timings_ms = {
            "preprocessing_ms": round(pre_ms, 2),
            "segmentation_ms": round(seg_ms, 2),
            "detection_ms": round(det_ms, 2),
            "tracking_ms": round(trk_ms, 2),
            "analysis_ms": round(ana_ms, 2),
        }
        session.executed_at = datetime.now(timezone.utc).isoformat()
        return session

    def get_frame_visuals(
        self,
        session: AnalysisSession,
        frame_index: int,
        colormap: str = "gray",
        tail_length: int = 15,
    ) -> dict:
        """Render base64 PNG views and intensity histogram for a requested frame."""
        if not (0 <= frame_index < session.sequence.num_frames):
            raise DatasetNotFoundError(
                f"Frame {frame_index} out of bounds [0, {session.sequence.num_frames - 1}]."
            )

        pre_res = session.preprocessed_frames[frame_index]
        seg_res = session.segmentation_results[frame_index]

        seg_overlay_rgb = render_segmentation_overlay(pre_res.raw_gray, seg_res.label_map)
        trk_overlay_rgb = render_tracking_overlay(
            pre_res.raw_gray,
            frame_index=frame_index,
            tracks_rows=session.tracking_output.track_points,
            tail_length=tail_length,
        )

        # Compute 24-bin intensity histogram of the raw single-channel frame
        raw_vals = pre_res.raw_gray.ravel()
        counts, edges = np.histogram(raw_vals, bins=24)
        hist = [
            {
                "bin": f"{edges[i]:.0f}-{edges[i + 1]:.0f}",
                "count": int(counts[i]),
            }
            for i in range(len(counts))
        ]

        frame_detections = [d for d in session.detections if d["frame"] == frame_index]
        seg_area_px = int(np.sum(seg_res.binary_mask))
        total_px = int(seg_res.binary_mask.size)
        seg_area_pct = round((seg_area_px / max(1, total_px)) * 100.0, 3)

        return {
            "frame": frame_index,
            "original_image_b64": gray_to_png_base64(pre_res.raw_gray, colormap=colormap),
            "preprocessed_image_b64": gray_to_png_base64(pre_res.processed, colormap=colormap),
            "segmentation_mask_b64": gray_to_png_base64((seg_res.binary_mask.astype(np.uint8) * 255), colormap="gray"),
            "segmentation_overlay_b64": rgb_to_png_base64(seg_overlay_rgb),
            "tracking_overlay_b64": rgb_to_png_base64(trk_overlay_rgb),
            "raw_metrics": pre_res.raw_metrics.to_dict(),
            "processed_metrics": pre_res.processed_metrics.to_dict(),
            "applied_steps": pre_res.applied_steps,
            "scientific_notes": pre_res.scientific_notes,
            "segmentation_summary": {
                "method": seg_res.method,
                "num_objects": seg_res.num_objects,
                "segmented_area_px": seg_area_px,
                "segmented_area_pct": seg_area_pct,
                "threshold_value": round(seg_res.threshold_value, 4)
                if seg_res.threshold_value is not None
                else None,
            },
            "intensity_histogram": hist,
            "frame_detections": frame_detections,
        }

    def export_detections_csv(self, session: AnalysisSession) -> str:
        return detections_to_csv(session.detections)

    def export_track_points_csv(self, session: AnalysisSession) -> str:
        return tracks_to_csv(session.tracking_output.track_points)

    def export_track_summaries_csv(self, session: AnalysisSession) -> str:
        return track_summaries_to_csv(session.tracking_output.track_summaries)


session_manager = SessionManager()
