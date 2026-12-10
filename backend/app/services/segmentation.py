"""Module C: Cellular & Fluorescent Object Segmentation.

Implements three interpretable baseline segmentation pipelines:
1. Otsu global thresholding + morphological cleanup + connected components
2. Local adaptive thresholding + morphological cleanup + connected components
3. Intensity-guided distance-transform marker-controlled Watershed splitting
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np
from scipy import ndimage
from skimage import feature, filters, measure, morphology, segmentation

from app.core.exceptions import InvalidParameterError


@dataclass
class SegmentationParams:
    """Configurable parameters for fluorescence object segmentation."""

    method: Literal["otsu", "adaptive", "watershed"] = "watershed"
    threshold_scale: float = 1.0
    adaptive_block_size: int = 35
    adaptive_offset: float = -0.02
    opening_radius: int = 1
    closing_radius: int = 1
    min_object_area: int = 20
    max_hole_area: int = 64
    watershed_min_distance: int = 8
    watershed_footprint_size: int = 5
    clear_border: bool = False

    def validate(self) -> None:
        if self.threshold_scale <= 0.0 or self.threshold_scale > 5.0:
            raise InvalidParameterError("threshold_scale must be in (0, 5].")
        if self.adaptive_block_size < 3 or self.adaptive_block_size % 2 == 0:
            raise InvalidParameterError("adaptive_block_size must be an odd integer >= 3.")
        if self.opening_radius < 0 or self.opening_radius > 15:
            raise InvalidParameterError("opening_radius must be in [0, 15].")
        if self.closing_radius < 0 or self.closing_radius > 15:
            raise InvalidParameterError("closing_radius must be in [0, 15].")
        if self.min_object_area < 1:
            raise InvalidParameterError("min_object_area must be >= 1.")
        if self.watershed_min_distance < 1:
            raise InvalidParameterError("watershed_min_distance must be >= 1.")


@dataclass
class SegmentationResult:
    """Output of single-frame segmentation."""

    binary_mask: np.ndarray  # bool (Y, X)
    label_map: np.ndarray  # int32 (Y, X), 0 = background, 1..N = objects
    num_objects: int
    threshold_value: float | None
    method: str


def _normalize_unit(image: np.ndarray) -> np.ndarray:
    arr = np.asarray(image, dtype=np.float64)
    lo, hi = float(np.min(arr)), float(np.max(arr))
    if hi <= lo:
        return np.zeros_like(arr)
    return (arr - lo) / (hi - lo)


def _morphological_cleanup(mask: np.ndarray, params: SegmentationParams) -> np.ndarray:
    cleaned = mask.astype(bool)
    if params.opening_radius > 0:
        cleaned = morphology.opening(cleaned, morphology.disk(params.opening_radius))
    if params.closing_radius > 0:
        cleaned = morphology.closing(cleaned, morphology.disk(params.closing_radius))
    if params.max_hole_area > 0:
        cleaned = morphology.remove_small_holes(cleaned, max_size=params.max_hole_area)
    if params.min_object_area > 1:
        cleaned = morphology.remove_small_objects(cleaned, max_size=max(0, params.min_object_area - 1))
    if params.clear_border:
        cleaned = segmentation.clear_border(cleaned)
    return cleaned


def _filter_small_labels(label_map: np.ndarray, min_area: int) -> np.ndarray:
    """Remove labeled instances smaller than min_area pixels and relabel sequentially."""
    if min_area <= 1 or int(np.max(label_map)) == 0:
        return label_map.astype(np.int32)
    counts = np.bincount(label_map.ravel())
    keep = counts >= min_area
    keep[0] = False
    filtered = np.where(keep[label_map], label_map, 0)
    relabeled, _, _ = segmentation.relabel_sequential(filtered)
    return relabeled.astype(np.int32)


def segment_frame(preprocessed_image: np.ndarray, params: SegmentationParams) -> SegmentationResult:
    """Segment fluorescent objects from a preprocessed 2D image."""
    params.validate()
    unit_img = _normalize_unit(preprocessed_image)

    if float(np.max(unit_img)) <= 0.0:
        empty_bool = np.zeros(unit_img.shape, dtype=bool)
        empty_lbl = np.zeros(unit_img.shape, dtype=np.int32)
        return SegmentationResult(empty_bool, empty_lbl, 0, None, params.method)

    threshold_val: float | None = None
    if params.method in {"otsu", "watershed"}:
        otsu_t = float(filters.threshold_otsu(unit_img))
        threshold_val = float(np.clip(otsu_t * params.threshold_scale, 0.0, 1.0))
        raw_mask = unit_img > threshold_val
    elif params.method == "adaptive":
        local_thresh = filters.threshold_local(
            unit_img,
            block_size=params.adaptive_block_size,
            method="gaussian",
            offset=params.adaptive_offset,
        )
        raw_mask = unit_img > local_thresh
    else:
        raise InvalidParameterError(f"Unsupported segmentation method '{params.method}'.")

    cleaned_mask = _morphological_cleanup(raw_mask, params)
    if not np.any(cleaned_mask):
        empty_lbl = np.zeros(unit_img.shape, dtype=np.int32)
        return SegmentationResult(cleaned_mask, empty_lbl, 0, threshold_val, params.method)

    if params.method in {"otsu", "adaptive"}:
        label_map = measure.label(cleaned_mask, connectivity=2).astype(np.int32)
        num_objects = int(label_map.max())
        return SegmentationResult(cleaned_mask, label_map, num_objects, threshold_val, params.method)

    # Intensity-guided Euclidean distance transform for marker-controlled watershed
    distance = ndimage.distance_transform_edt(cleaned_mask)
    max_d = float(np.max(distance))
    norm_dist = distance / max_d if max_d > 0 else distance
    # Blend geometric distance with normalized fluorescence intensity so touching Gaussian nuclei stay separable
    surface = ndimage.gaussian_filter(0.65 * norm_dist + 0.35 * unit_img, sigma=0.6)
    coords = feature.peak_local_max(
        surface,
        min_distance=params.watershed_min_distance,
        labels=cleaned_mask.astype(np.int32),
        exclude_border=False,
    )

    if len(coords) == 0:
        label_map = measure.label(cleaned_mask, connectivity=2).astype(np.int32)
    else:
        markers_mask = np.zeros(unit_img.shape, dtype=bool)
        markers_mask[tuple(coords.T)] = True
        markers = measure.label(markers_mask)
        label_map = segmentation.watershed(-surface, markers, mask=cleaned_mask).astype(np.int32)
        label_map = _filter_small_labels(label_map, params.min_object_area)

    binary_out = label_map > 0
    num_objects = int(label_map.max())
    return SegmentationResult(binary_out, label_map, num_objects, threshold_val, params.method)
