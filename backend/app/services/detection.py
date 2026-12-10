"""Module D: Object Detection & Morphological/Photometric Measurement.

Extracts quantitative descriptors per segmented object using raw intensity frames
so photometric values remain scientifically faithful.
"""

from __future__ import annotations

import math

import numpy as np
import pandas as pd
from skimage import measure


DETECTION_COLUMNS = [
    "frame",
    "object_id",
    "centroid_x",
    "centroid_y",
    "area_px",
    "bbox_min_row",
    "bbox_min_col",
    "bbox_max_row",
    "bbox_max_col",
    "mean_intensity",
    "max_intensity",
    "min_intensity",
    "integrated_intensity",
    "perimeter_px",
    "circularity",
    "eccentricity",
    "solidity",
    "major_axis_length_px",
    "minor_axis_length_px",
]


def measure_objects_in_frame(
    label_map: np.ndarray,
    raw_intensity_image: np.ndarray,
    frame_index: int,
) -> list[dict]:
    """Compute geometric and photometric descriptors for every labeled object in a frame."""
    if label_map.size == 0 or int(np.max(label_map)) == 0:
        return []

    raw_f = np.asarray(raw_intensity_image, dtype=np.float64)
    props = measure.regionprops(label_map.astype(np.int32), intensity_image=raw_f)
    records: list[dict] = []

    for prop in props:
        area = float(prop.area)
        perim = float(prop.perimeter)
        circularity = min(1.0, (4.0 * math.pi * area) / (perim * perim)) if perim > 1e-9 else 0.0
        cy, cx = prop.centroid
        minr, minc, maxr, maxc = prop.bbox
        mean_int = float(prop.intensity_mean)
        integrated_int = mean_int * area

        records.append(
            {
                "frame": int(frame_index),
                "object_id": int(prop.label),
                "centroid_x": round(float(cx), 3),
                "centroid_y": round(float(cy), 3),
                "area_px": round(area, 2),
                "bbox_min_row": int(minr),
                "bbox_min_col": int(minc),
                "bbox_max_row": int(maxr),
                "bbox_max_col": int(maxc),
                "mean_intensity": round(mean_int, 4),
                "max_intensity": round(float(prop.intensity_max), 4),
                "min_intensity": round(float(prop.intensity_min), 4),
                "integrated_intensity": round(integrated_int, 4),
                "perimeter_px": round(perim, 3),
                "circularity": round(circularity, 4),
                "eccentricity": round(float(prop.eccentricity), 4),
                "solidity": round(float(prop.solidity), 4),
                "major_axis_length_px": round(float(prop.axis_major_length), 3),
                "minor_axis_length_px": round(float(prop.axis_minor_length), 3),
            }
        )

    return records


def detections_to_dataframe(detections: list[dict]) -> pd.DataFrame:
    """Convert detection records into a standardized Pandas DataFrame."""
    if not detections:
        return pd.DataFrame(columns=DETECTION_COLUMNS)
    df = pd.DataFrame(detections)
    for col in DETECTION_COLUMNS:
        if col not in df.columns:
            df[col] = np.nan
    return df[DETECTION_COLUMNS]


def detections_to_csv(detections: list[dict]) -> str:
    """Serialize detection records to RFC-4180 CSV string."""
    df = detections_to_dataframe(detections)
    return df.to_csv(index=False)
