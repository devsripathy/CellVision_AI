"""Module E: Multi-Frame Object Tracking.

Implements:
1. Trackpy Crocker-Grier predictive/adaptive linking (`trackpy.link`)
2. Optimal bipartite Nearest-Neighbor linking (`scipy.optimize.linear_sum_assignment`)

Scientific integrity rules:
- Missing detections (object disappearance for 1..memory frames) are bridged
  across gaps WITHOUT inventing or interpolating synthetic coordinates.
- Measurements are reported strictly in pixels and frames unless explicit
  physical calibration (pixel_size_um, frame_interval_s) is provided.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Literal

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist
import trackpy as tp

from app.core.exceptions import InvalidParameterError


@dataclass
class TrackingParams:
    """Configurable parameters for multi-frame object linking."""

    method: Literal["trackpy", "nearest_neighbor"] = "trackpy"
    search_range_px: float = 25.0
    memory_frames: int = 2
    min_track_length: int = 2
    pixel_size_um: float | None = None
    frame_interval_s: float | None = None

    def validate(self) -> None:
        if self.search_range_px <= 0.0 or self.search_range_px > 500.0:
            raise InvalidParameterError("search_range_px must be in (0, 500].")
        if self.memory_frames < 0 or self.memory_frames > 20:
            raise InvalidParameterError("memory_frames must be in [0, 20].")
        if self.min_track_length < 1:
            raise InvalidParameterError("min_track_length must be >= 1.")
        if self.pixel_size_um is not None and self.pixel_size_um <= 0.0:
            raise InvalidParameterError("pixel_size_um must be > 0 when specified.")
        if self.frame_interval_s is not None and self.frame_interval_s <= 0.0:
            raise InvalidParameterError("frame_interval_s must be > 0 when specified.")


@dataclass
class TrackingOutput:
    """Complete per-point and per-track trajectory outputs."""

    track_points: list[dict] = field(default_factory=list)
    track_summaries: list[dict] = field(default_factory=list)
    units: dict[str, str] = field(default_factory=dict)
    num_tracks: int = 0
    num_unfiltered_tracks: int = 0
    gap_events_count: int = 0


def _link_nearest_neighbor(df: pd.DataFrame, search_range: float, memory: int) -> pd.DataFrame:
    """Optimal bipartite Hungarian linking with finite memory gap buffer."""
    out = df.copy()
    out["particle"] = -1

    frames = sorted(out["frame"].unique().tolist())
    if not frames:
        return out

    # Track state: track_id -> (last_x, last_y, last_frame)
    active_tracks: dict[int, tuple[float, float, int]] = {}
    next_track_id = 1

    first_idx = out.index[out["frame"] == frames[0]].tolist()
    for idx in first_idx:
        tid = next_track_id
        next_track_id += 1
        out.at[idx, "particle"] = tid
        active_tracks[tid] = (
            float(out.at[idx, "x"]),
            float(out.at[idx, "y"]),
            int(frames[0]),
        )

    for f in frames[1:]:
        # Retain tracks seen within [f - 1 - memory, f - 1]
        eligible_ids = [
            tid for tid, (_, _, last_f) in active_tracks.items() if 0 < (f - last_f) <= (memory + 1)
        ]
        cur_indices = out.index[out["frame"] == f].tolist()

        if eligible_ids and cur_indices:
            prev_coords = np.array(
                [[active_tracks[tid][0], active_tracks[tid][1]] for tid in eligible_ids],
                dtype=np.float64,
            )
            cur_coords = out.loc[cur_indices, ["x", "y"]].to_numpy(dtype=np.float64)
            dist_matrix = cdist(prev_coords, cur_coords, metric="euclidean")

            # Use a large finite penalty outside search_range so linear_sum_assignment stays feasible
            big_cost = 1e9
            cost_matrix = np.where(dist_matrix <= search_range, dist_matrix, big_cost)
            row_ind, col_ind = linear_sum_assignment(cost_matrix)

            matched_cols: set[int] = set()
            for r, c in zip(row_ind, col_ind):
                if dist_matrix[r, c] <= search_range:
                    tid = eligible_ids[r]
                    idx = cur_indices[c]
                    out.at[idx, "particle"] = tid
                    active_tracks[tid] = (
                        float(out.at[idx, "x"]),
                        float(out.at[idx, "y"]),
                        int(f),
                    )
                    matched_cols.add(c)

            for c, idx in enumerate(cur_indices):
                if c not in matched_cols:
                    tid = next_track_id
                    next_track_id += 1
                    out.at[idx, "particle"] = tid
                    active_tracks[tid] = (
                        float(out.at[idx, "x"]),
                        float(out.at[idx, "y"]),
                        int(f),
                    )
        else:
            for idx in cur_indices:
                tid = next_track_id
                next_track_id += 1
                out.at[idx, "particle"] = tid
                active_tracks[tid] = (
                    float(out.at[idx, "x"]),
                    float(out.at[idx, "y"]),
                    int(f),
                )

    return out


def _link_with_trackpy(df: pd.DataFrame, search_range: float, memory: int) -> pd.DataFrame:
    """Link detections using Trackpy's Crocker-Grier algorithm with adaptive fallback."""
    tp.quiet(suppress=True)
    try:
        linked = tp.link(
            df,
            search_range=search_range,
            memory=memory,
            adaptive_stop=max(2.0, search_range * 0.25),
            adaptive_step=0.95,
        )
        return linked
    except Exception:
        # Fallback if a dense cluster exceeds Trackpy subnet complexity limits
        return _link_nearest_neighbor(df, search_range=search_range, memory=memory)


def track_objects(detections: list[dict], params: TrackingParams) -> TrackingOutput:
    """Link object detections across frames and compute movement trajectories."""
    params.validate()
    calibrated_space = params.pixel_size_um is not None
    calibrated_time = params.frame_interval_s is not None

    units = {
        "spatial": "um" if calibrated_space else "pixels",
        "temporal": "seconds" if calibrated_time else "frames",
        "speed": (
            "um/s"
            if (calibrated_space and calibrated_time)
            else ("um/frame" if calibrated_space else ("px/s" if calibrated_time else "px/frame"))
        ),
        "calibrated_spatial": str(calibrated_space),
        "calibrated_temporal": str(calibrated_time),
    }

    if not detections:
        return TrackingOutput(units=units)

    df = pd.DataFrame(detections).copy()
    df["x"] = df["centroid_x"].astype(float)
    df["y"] = df["centroid_y"].astype(float)
    df["frame"] = df["frame"].astype(int)
    df = df.sort_values(["frame", "object_id"]).reset_index(drop=True)

    if params.method == "trackpy":
        linked = _link_with_trackpy(df, params.search_range_px, params.memory_frames)
    else:
        linked = _link_nearest_neighbor(df, params.search_range_px, params.memory_frames)

    linked["particle"] = linked["particle"].astype(int)
    num_unfiltered = int(linked["particle"].nunique())

    # Filter short spurious tracks
    counts = linked.groupby("particle")["frame"].count()
    valid_ids = sorted(counts[counts >= params.min_track_length].index.tolist())
    if not valid_ids:
        return TrackingOutput(
            units=units,
            num_tracks=0,
            num_unfiltered_tracks=num_unfiltered,
        )

    # Relabel valid tracks sequentially starting at 1 for clarity
    id_remap = {old_id: new_id for new_id, old_id in enumerate(valid_ids, start=1)}
    filtered = linked[linked["particle"].isin(valid_ids)].copy()
    filtered["track_id"] = filtered["particle"].map(id_remap)
    filtered = filtered.sort_values(["track_id", "frame"]).reset_index(drop=True)

    track_points: list[dict] = []
    track_summaries: list[dict] = []
    total_gaps = 0

    for tid, group in filtered.groupby("track_id", sort=True):
        grp = group.sort_values("frame").reset_index(drop=True)
        cum_dist = 0.0
        step_speeds: list[float] = []
        missing_in_track = 0

        x0 = float(grp.at[0, "centroid_x"])
        y0 = float(grp.at[0, "centroid_y"])

        for i in range(len(grp)):
            row = grp.iloc[i]
            f_cur = int(row["frame"])
            cx = float(row["centroid_x"])
            cy = float(row["centroid_y"])

            if i == 0:
                dx = 0.0
                dy = 0.0
                disp = 0.0
                delta_f = 0
                speed = 0.0
                gap_flag = False
            else:
                prev = grp.iloc[i - 1]
                f_prev = int(prev["frame"])
                delta_f = max(1, f_cur - f_prev)
                if delta_f > 1:
                    gap_flag = True
                    missing_in_track += delta_f - 1
                    total_gaps += 1
                else:
                    gap_flag = False
                dx = cx - float(prev["centroid_x"])
                dy = cy - float(prev["centroid_y"])
                disp = math.hypot(dx, dy)
                cum_dist += disp
                speed = disp / float(delta_f)
                step_speeds.append(speed)

            pt = {
                "track_id": int(tid),
                "frame": f_cur,
                "object_id": int(row["object_id"]),
                "centroid_x": round(cx, 3),
                "centroid_y": round(cy, 3),
                "dx_px": round(dx, 4),
                "dy_px": round(dy, 4),
                "displacement_px": round(disp, 4),
                "cumulative_distance_px": round(cum_dist, 4),
                "delta_frames": int(delta_f),
                "speed_px_per_frame": round(speed, 4),
                "after_gap": gap_flag,
                "area_px": round(float(row["area_px"]), 2),
                "mean_intensity": round(float(row["mean_intensity"]), 4),
                "displacement_um": (
                    round(disp * params.pixel_size_um, 4) if calibrated_space else None
                ),
                "speed_um_per_s": (
                    round((disp * params.pixel_size_um) / params.frame_interval_s, 4)
                    if (calibrated_space and calibrated_time)
                    else None
                ),
            }
            track_points.append(pt)

        start_f = int(grp["frame"].iloc[0])
        end_f = int(grp["frame"].iloc[-1])
        obs_frames = len(grp)
        span_frames = (end_f - start_f) + 1
        x_end = float(grp["centroid_x"].iloc[-1])
        y_end = float(grp["centroid_y"].iloc[-1])
        net_disp = math.hypot(x_end - x0, y_end - y0)
        mean_speed = (cum_dist / max(1, end_f - start_f)) if end_f > start_f else 0.0
        max_speed = max(step_speeds) if step_speeds else 0.0
        confinement = (net_disp / cum_dist) if cum_dist > 1e-9 else 0.0

        track_summaries.append(
            {
                "track_id": int(tid),
                "start_frame": start_f,
                "end_frame": end_f,
                "observed_frames": int(obs_frames),
                "span_frames": int(span_frames),
                "missing_frames": int(missing_in_track),
                "total_distance_px": round(cum_dist, 4),
                "net_displacement_px": round(net_disp, 4),
                "confinement_ratio": round(confinement, 4),
                "mean_speed_px_per_frame": round(mean_speed, 4),
                "max_speed_px_per_frame": round(max_speed, 4),
                "mean_area_px": round(float(grp["area_px"].mean()), 2),
                "mean_intensity": round(float(grp["mean_intensity"].mean()), 4),
                "total_distance_um": (
                    round(cum_dist * params.pixel_size_um, 4) if calibrated_space else None
                ),
                "net_displacement_um": (
                    round(net_disp * params.pixel_size_um, 4) if calibrated_space else None
                ),
                "mean_speed_um_per_s": (
                    round((mean_speed * params.pixel_size_um) / params.frame_interval_s, 4)
                    if (calibrated_space and calibrated_time)
                    else None
                ),
                "duration_s": (
                    round((end_f - start_f) * params.frame_interval_s, 3) if calibrated_time else None
                ),
            }
        )

    return TrackingOutput(
        track_points=track_points,
        track_summaries=track_summaries,
        units=units,
        num_tracks=len(track_summaries),
        num_unfiltered_tracks=num_unfiltered,
        gap_events_count=total_gaps,
    )


def tracks_to_csv(track_points: list[dict]) -> str:
    """Serialize per-point trajectory records to CSV."""
    if not track_points:
        cols = [
            "track_id",
            "frame",
            "object_id",
            "centroid_x",
            "centroid_y",
            "dx_px",
            "dy_px",
            "displacement_px",
            "cumulative_distance_px",
            "delta_frames",
            "speed_px_per_frame",
            "after_gap",
            "area_px",
            "mean_intensity",
        ]
        return pd.DataFrame(columns=cols).to_csv(index=False)
    return pd.DataFrame(track_points).to_csv(index=False)


def track_summaries_to_csv(track_summaries: list[dict]) -> str:
    """Serialize per-track summary records to CSV."""
    if not track_summaries:
        cols = [
            "track_id",
            "start_frame",
            "end_frame",
            "observed_frames",
            "span_frames",
            "missing_frames",
            "total_distance_px",
            "net_displacement_px",
            "confinement_ratio",
            "mean_speed_px_per_frame",
            "max_speed_px_per_frame",
            "mean_area_px",
            "mean_intensity",
        ]
        return pd.DataFrame(columns=cols).to_csv(index=False)
    return pd.DataFrame(track_summaries).to_csv(index=False)
