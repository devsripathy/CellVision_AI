"""Module F: Quantitative Spatiotemporal Movement & Fluorescence Analysis.

Computes frame-level summaries, speed/displacement distributions, and ensemble
Mean Squared Displacement (MSD) curves with explicit pixel/frame or calibrated units.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from app.services.tracking import TrackingOutput


def _build_histogram(values: np.ndarray, bins: int = 12) -> list[dict]:
    if values.size == 0:
        return []
    lo = float(np.min(values))
    hi = float(np.max(values))
    if hi <= lo:
        return [{"bin_label": f"{lo:.2f}", "bin_start": lo, "bin_end": hi, "count": int(values.size)}]
    counts, edges = np.histogram(values, bins=bins)
    result = []
    for i, c in enumerate(counts):
        result.append(
            {
                "bin_label": f"{edges[i]:.2f}-{edges[i + 1]:.2f}",
                "bin_start": round(float(edges[i]), 4),
                "bin_end": round(float(edges[i + 1]), 4),
                "count": int(c),
            }
        )
    return result


def compute_msd_curve(track_points: list[dict], max_lag: int = 15) -> list[dict]:
    """Compute ensemble Mean Squared Displacement MSD(dt) in px^2 without interpolating gaps."""
    if not track_points:
        return []
    df = pd.DataFrame(track_points)
    by_track = {}
    for tid, grp in df.groupby("track_id"):
        by_track[int(tid)] = {
            int(row["frame"]): (float(row["centroid_x"]), float(row["centroid_y"]))
            for _, row in grp.iterrows()
        }

    msd_rows = []
    for lag in range(1, max_lag + 1):
        sq_disps = []
        for frame_map in by_track.values():
            for f, (x0, y0) in frame_map.items():
                if (f + lag) in frame_map:
                    x1, y1 = frame_map[f + lag]
                    sq_disps.append((x1 - x0) ** 2 + (y1 - y0) ** 2)
        if sq_disps:
            arr = np.asarray(sq_disps, dtype=np.float64)
            msd_rows.append(
                {
                    "lag_frames": int(lag),
                    "msd_px2": round(float(np.mean(arr)), 4),
                    "std_px2": round(float(np.std(arr)), 4),
                    "num_pairs": int(arr.size),
                }
            )
    return msd_rows


def compute_quantitative_analysis(
    num_frames: int,
    detections: list[dict],
    tracking_output: TrackingOutput,
) -> dict:
    """Compute complete quantitative metrics per frame and across trajectories."""
    det_df = pd.DataFrame(detections) if detections else pd.DataFrame()
    trk_df = pd.DataFrame(tracking_output.track_points) if tracking_output.track_points else pd.DataFrame()
    sum_df = pd.DataFrame(tracking_output.track_summaries) if tracking_output.track_summaries else pd.DataFrame()

    frame_series = []
    for f in range(num_frames):
        if not det_df.empty:
            f_det = det_df[det_df["frame"] == f]
        else:
            f_det = pd.DataFrame()

        obj_count = int(len(f_det))
        mean_area = float(f_det["area_px"].mean()) if obj_count > 0 else 0.0
        std_area = float(f_det["area_px"].std(ddof=0)) if obj_count > 0 else 0.0
        mean_int = float(f_det["mean_intensity"].mean()) if obj_count > 0 else 0.0
        std_int = float(f_det["mean_intensity"].std(ddof=0)) if obj_count > 0 else 0.0

        mean_disp = 0.0
        mean_speed = 0.0
        if not trk_df.empty and f > 0:
            f_trk = trk_df[(trk_df["frame"] == f) & (trk_df["delta_frames"] > 0)]
            if not f_trk.empty:
                mean_disp = float(f_trk["displacement_px"].mean())
                mean_speed = float(f_trk["speed_px_per_frame"].mean())

        frame_series.append(
            {
                "frame": int(f),
                "object_count": obj_count,
                "mean_area_px": round(mean_area, 3),
                "std_area_px": round(std_area, 3),
                "mean_intensity": round(mean_int, 4),
                "std_intensity": round(std_int, 4),
                "mean_displacement_px": round(mean_disp, 4),
                "mean_speed_px_per_frame": round(mean_speed, 4),
            }
        )

    step_disps = np.array([], dtype=np.float64)
    if not trk_df.empty:
        valid_steps = trk_df[trk_df["delta_frames"] > 0]
        step_disps = valid_steps["displacement_px"].to_numpy(dtype=np.float64)

    track_speeds = np.array([], dtype=np.float64)
    track_durations = np.array([], dtype=np.float64)
    if not sum_df.empty:
        track_speeds = sum_df["mean_speed_px_per_frame"].to_numpy(dtype=np.float64)
        track_durations = sum_df["observed_frames"].to_numpy(dtype=np.float64)

    summary = {
        "total_frames": int(num_frames),
        "total_detections": int(len(detections)),
        "mean_objects_per_frame": round(float(np.mean([r["object_count"] for r in frame_series])), 3)
        if frame_series
        else 0.0,
        "mean_object_area_px": round(float(det_df["area_px"].mean()), 3) if not det_df.empty else 0.0,
        "mean_fluorescence_intensity": round(float(det_df["mean_intensity"].mean()), 4)
        if not det_df.empty
        else 0.0,
        "total_tracks": int(tracking_output.num_tracks),
        "mean_step_displacement_px": round(float(np.mean(step_disps)), 4) if step_disps.size > 0 else 0.0,
        "median_step_displacement_px": round(float(np.median(step_disps)), 4) if step_disps.size > 0 else 0.0,
        "mean_track_speed_px_per_frame": round(float(np.mean(track_speeds)), 4)
        if track_speeds.size > 0
        else 0.0,
        "mean_track_duration_frames": round(float(np.mean(track_durations)), 3)
        if track_durations.size > 0
        else 0.0,
        "gap_events_bridged": int(tracking_output.gap_events_count),
    }

    return {
        "units": tracking_output.units,
        "summary": summary,
        "frame_series": frame_series,
        "displacement_histogram": _build_histogram(step_disps, bins=12),
        "velocity_histogram": _build_histogram(track_speeds, bins=12),
        "msd_curve": compute_msd_curve(tracking_output.track_points, max_lag=max(1, min(15, num_frames - 1))),
    }
