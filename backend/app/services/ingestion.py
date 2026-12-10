"""Module A: Microscopy Image Ingestion & Validation.

Supports:
- Single 2D TIFF, multi-page TIFF stacks (T, Y, X) or (T, C, Y, X) / (T, Y, X, C)
- PNG and JPEG images
- Time-lapse image sequences (ordered lists of files or directories)

Validates dimensions, pixel dtypes, finiteness, and file sizes without silent
misinterpretation of axes.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Sequence

import numpy as np
import tifffile
from PIL import Image, UnidentifiedImageError

from app.core.config import settings
from app.core.exceptions import ImageIngestionError

SUPPORTED_EXTENSIONS = {".tif", ".tiff", ".png", ".jpg", ".jpeg"}


@dataclass
class ImageSequenceData:
    """Canonical representation of an ingested microscopy image or time-lapse stack.

    Internal canonical shape is always 4D: (T, C, Y, X) in numeric dtype
    (uint8, uint16, float32, etc.) without silent rescaling.
    """

    data: np.ndarray  # shape: (T, C, Y, X)
    source_name: str
    modality: str
    dtype_name: str
    axis_interpretation: str
    warnings: list[str] = field(default_factory=list)
    pixel_size_um: float | None = None
    frame_interval_s: float | None = None
    ground_truth_masks: np.ndarray | None = None  # optional (T, Y, X) int32
    ground_truth_tracks: list[dict] | None = None
    is_synthetic: bool = False
    license_info: str = "User-supplied data"

    @property
    def num_frames(self) -> int:
        return int(self.data.shape[0])

    @property
    def num_channels(self) -> int:
        return int(self.data.shape[1])

    @property
    def height(self) -> int:
        return int(self.data.shape[2])

    @property
    def width(self) -> int:
        return int(self.data.shape[3])

    def get_frame(self, frame_idx: int, channel_idx: int = 0) -> np.ndarray:
        """Return a 2D (Y, X) array for a specific frame and channel."""
        if not (0 <= frame_idx < self.num_frames):
            raise ImageIngestionError(f"Frame index {frame_idx} out of range [0, {self.num_frames - 1}]")
        if not (0 <= channel_idx < self.num_channels):
            raise ImageIngestionError(f"Channel index {channel_idx} out of range [0, {self.num_channels - 1}]")
        return self.data[frame_idx, channel_idx]

    def summary_metadata(self) -> dict:
        """Return structured metadata dictionary."""
        arr = self.data
        finite_vals = arr[np.isfinite(arr)]
        min_val = float(np.min(finite_vals)) if finite_vals.size > 0 else 0.0
        max_val = float(np.max(finite_vals)) if finite_vals.size > 0 else 0.0
        mean_val = float(np.mean(finite_vals)) if finite_vals.size > 0 else 0.0
        return {
            "source_name": self.source_name,
            "modality": self.modality,
            "num_frames": self.num_frames,
            "num_channels": self.num_channels,
            "height": self.height,
            "width": self.width,
            "dtype": self.dtype_name,
            "axis_interpretation": self.axis_interpretation,
            "intensity_min": round(min_val, 4),
            "intensity_max": round(max_val, 4),
            "intensity_mean": round(mean_val, 4),
            "pixel_size_um": self.pixel_size_um,
            "frame_interval_s": self.frame_interval_s,
            "has_ground_truth_masks": self.ground_truth_masks is not None,
            "has_ground_truth_tracks": self.ground_truth_tracks is not None,
            "is_synthetic": self.is_synthetic,
            "license_info": self.license_info,
            "warnings": list(self.warnings),
        }


def _natural_sort_key(name: str) -> list[int | str]:
    return [int(tok) if tok.isdigit() else tok.lower() for tok in re.split(r"(\d+)", name)]


def _validate_array(arr: np.ndarray, filename: str) -> None:
    if arr.size == 0:
        raise ImageIngestionError(f"Image '{filename}' contains zero pixels.")
    if arr.ndim < 2 or arr.ndim > 4:
        raise ImageIngestionError(
            f"Image '{filename}' has unsupported dimensionality {arr.ndim}D (expected 2D-4D)."
        )
    if np.issubdtype(arr.dtype, np.complexfloating) or arr.dtype == object:
        raise ImageIngestionError(f"Image '{filename}' has unsupported pixel type '{arr.dtype}'.")
    if np.issubdtype(arr.dtype, np.floating) and not np.any(np.isfinite(arr)):
        raise ImageIngestionError(f"Image '{filename}' contains no finite intensity values.")


def _canonicalize_tiff_array(arr: np.ndarray, axes: str | None) -> tuple[np.ndarray, str, list[str]]:
    """Convert an arbitrary TIFF array with optional ImageJ/OME axes string to (T, C, Y, X)."""
    warnings: list[str] = []
    if arr.ndim == 2:
        return arr[np.newaxis, np.newaxis, :, :], "2D single-frame (Y, X) -> (1, 1, Y, X)", warnings

    if arr.ndim == 3:
        if axes and "C" in axes and "T" not in axes and axes.upper() in {"CYX", "YXC"}:
            if axes.upper() == "CYX":
                out = arr[np.newaxis, :, :, :]
                return out, f"Multi-channel 2D ({axes}) -> (1, C, Y, X)", warnings
            out = np.transpose(arr, (2, 0, 1))[np.newaxis, :, :, :]
            return out, f"Multi-channel 2D ({axes}) -> (1, C, Y, X)", warnings
        if axes and ("T" in axes or "Z" in axes) and axes.upper() in {"TYX", "ZYX"}:
            if axes.upper() == "ZYX":
                warnings.append("TIFF axes labeled 'ZYX' interpreted as frame sequence (T, 1, Y, X).")
            return arr[:, np.newaxis, :, :], f"3D stack ({axes}) -> (T, 1, Y, X)", warnings
        # Heuristic without explicit axes: if last dim is 3 or 4 (RGB/RGBA), treat as channels; otherwise time-lapse
        if arr.shape[2] in (3, 4) and arr.shape[0] > 16 and arr.shape[1] > 16:
            out = np.transpose(arr, (2, 0, 1))[np.newaxis, :, :, :]
            warnings.append(
                f"3D shape {arr.shape} without explicit TIFF axes interpreted as single multi-channel RGB/RGBA frame (1, {arr.shape[2]}, Y, X)."
            )
            return out, "Inferred (Y, X, C) -> (1, C, Y, X)", warnings
        warnings.append(
            f"3D TIFF shape {arr.shape} without explicit axes interpreted as time-lapse sequence (T={arr.shape[0]}, 1, Y, X)."
        )
        return arr[:, np.newaxis, :, :], "Inferred multi-page stack (T, Y, X) -> (T, 1, Y, X)", warnings

    if arr.ndim == 4:
        ax = (axes or "").upper()
        if ax == "TCYX":
            return arr, "4D stack (TCYX)", warnings
        if ax == "TYXC":
            return np.transpose(arr, (0, 3, 1, 2)), "4D stack (TYXC) -> (T, C, Y, X)", warnings
        if ax == "CTYX":
            return np.transpose(arr, (1, 0, 2, 3)), "4D stack (CTYX) -> (T, C, Y, X)", warnings
        if ax == "ZCYX":
            warnings.append("4D TIFF axes 'ZCYX' interpreted as (T, C, Y, X).")
            return arr, "4D stack (ZCYX) -> (T, C, Y, X)", warnings
        if arr.shape[3] in (3, 4) and arr.shape[1] > 16 and arr.shape[2] > 16:
            warnings.append(
                f"4D shape {arr.shape} without explicit axes interpreted as (T, Y, X, C)."
            )
            return np.transpose(arr, (0, 3, 1, 2)), "Inferred (T, Y, X, C) -> (T, C, Y, X)", warnings
        if arr.shape[1] <= 8:
            warnings.append(
                f"4D shape {arr.shape} without explicit axes interpreted as (T, C, Y, X)."
            )
            return arr, "Inferred (T, C, Y, X)", warnings
        raise ImageIngestionError(
            f"Ambiguous 4D TIFF shape {arr.shape} with axes='{axes}'. Cannot interpret safely without risking axis confusion."
        )

    raise ImageIngestionError(f"Unsupported TIFF dimensionality {arr.ndim}D.")


def _decode_single_file_bytes(raw_bytes: bytes, filename: str) -> tuple[np.ndarray, str, str, list[str]]:
    """Decode bytes of a single TIFF, PNG, or JPEG file into (T, C, Y, X)."""
    if not raw_bytes:
        raise ImageIngestionError(f"Uploaded file '{filename}' is empty (0 bytes).")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise ImageIngestionError(
            f"File '{filename}' ({len(raw_bytes)} bytes) exceeds max upload limit ({settings.max_upload_bytes} bytes)."
        )

    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ImageIngestionError(
            f"Unsupported file format '{ext}' for '{filename}'. Supported formats: {sorted(SUPPORTED_EXTENSIONS)}"
        )

    if ext in {".tif", ".tiff"}:
        try:
            with tifffile.TiffFile(io.BytesIO(raw_bytes)) as tif:
                series = tif.series[0] if tif.series else None
                axes = series.axes if series is not None else None
                arr = tif.asarray()
        except Exception as exc:
            raise ImageIngestionError(f"Failed to decode TIFF '{filename}': {exc}") from exc

        _validate_array(arr, filename)
        canonical, interp, warnings = _canonicalize_tiff_array(arr, axes)
        return canonical, str(arr.dtype), interp, warnings

    # PNG / JPEG via Pillow
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            arr = np.asarray(img)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageIngestionError(f"Failed to decode image '{filename}': {exc}") from exc

    _validate_array(arr, filename)
    if arr.ndim == 2:
        canonical = arr[np.newaxis, np.newaxis, :, :]
        interp = "2D grayscale image (Y, X) -> (1, 1, Y, X)"
    elif arr.ndim == 3:
        canonical = np.transpose(arr, (2, 0, 1))[np.newaxis, :, :, :]
        interp = f"2D multi-channel image (Y, X, {arr.shape[2]}) -> (1, {arr.shape[2]}, Y, X)"
    else:
        raise ImageIngestionError(f"Unsupported {arr.ndim}D layout in '{filename}'.")

    return canonical, str(arr.dtype), interp, []


def ingest_files(
    files: Sequence[tuple[str, bytes]],
    source_name: str | None = None,
    modality: str = "Fluorescence microscopy",
    pixel_size_um: float | None = None,
    frame_interval_s: float | None = None,
) -> ImageSequenceData:
    """Ingest one or more uploaded microscopy files into a validated ImageSequenceData object."""
    if not files:
        raise ImageIngestionError("No image files provided for ingestion.")

    if len(files) == 1:
        fname, raw = files[0]
        canonical, dtype_name, interp, warnings = _decode_single_file_bytes(raw, fname)
        _validate_sequence_limits(canonical, fname)
        return ImageSequenceData(
            data=canonical,
            source_name=source_name or fname,
            modality=modality,
            dtype_name=dtype_name,
            axis_interpretation=interp,
            warnings=warnings,
            pixel_size_um=pixel_size_um,
            frame_interval_s=frame_interval_s,
        )

    # Multiple files -> sort naturally as a time-lapse sequence
    ordered = sorted(files, key=lambda item: _natural_sort_key(item[0]))
    frames: list[np.ndarray] = []
    all_warnings: list[str] = []
    ref_shape: tuple[int, int, int] | None = None
    ref_dtype: np.dtype | None = None

    for fname, raw in ordered:
        canonical, _, _, warnings = _decode_single_file_bytes(raw, fname)
        all_warnings.extend(warnings)
        if canonical.shape[0] != 1:
            raise ImageIngestionError(
                f"Multi-file sequence upload expects single-frame files, but '{fname}' has {canonical.shape[0]} frames."
            )
        frame_cyx = canonical[0]
        if ref_shape is None:
            ref_shape = frame_cyx.shape
            ref_dtype = frame_cyx.dtype
        else:
            if frame_cyx.shape != ref_shape:
                raise ImageIngestionError(
                    f"Frame dimension mismatch in sequence: '{fname}' has shape {frame_cyx.shape}, expected {ref_shape}."
                )
            if frame_cyx.dtype != ref_dtype:
                all_warnings.append(
                    f"Frame '{fname}' dtype ({frame_cyx.dtype}) differs from first frame ({ref_dtype}); promoting safely."
                )
        frames.append(frame_cyx)

    stacked = np.stack(frames, axis=0)
    _validate_sequence_limits(stacked, source_name or f"{len(files)}-frame sequence")
    return ImageSequenceData(
        data=stacked,
        source_name=source_name or f"{ordered[0][0]} .. {ordered[-1][0]} ({len(files)} frames)",
        modality=modality,
        dtype_name=str(stacked.dtype),
        axis_interpretation=f"Ordered {len(files)}-file sequence -> (T={len(files)}, C={stacked.shape[1]}, Y, X)",
        warnings=list(dict.fromkeys(all_warnings)),
        pixel_size_um=pixel_size_um,
        frame_interval_s=frame_interval_s,
    )


def ingest_directory(
    directory: Path,
    pattern: str = "*.tif*",
    source_name: str | None = None,
    modality: str = "Fluorescence microscopy",
    pixel_size_um: float | None = None,
    frame_interval_s: float | None = None,
) -> ImageSequenceData:
    """Ingest a local directory of ordered time-lapse frames."""
    if not directory.exists() or not directory.is_dir():
        raise ImageIngestionError(f"Dataset directory not found: {directory}")

    paths = sorted(
        [p for p in directory.glob(pattern) if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS],
        key=lambda p: _natural_sort_key(p.name),
    )
    if not paths:
        raise ImageIngestionError(f"No matching image files ({pattern}) found in {directory}")

    payload = [(p.name, p.read_bytes()) for p in paths]
    return ingest_files(
        payload,
        source_name=source_name or directory.name,
        modality=modality,
        pixel_size_um=pixel_size_um,
        frame_interval_s=frame_interval_s,
    )


def _validate_sequence_limits(arr: np.ndarray, label: str) -> None:
    t, c, h, w = arr.shape
    if t > settings.max_frames_per_sequence:
        raise ImageIngestionError(
            f"Sequence '{label}' has {t} frames, exceeding limit of {settings.max_frames_per_sequence}."
        )
    if h * w > settings.max_image_pixels:
        raise ImageIngestionError(
            f"Frame size {w}x{h} ({h * w} px) in '{label}' exceeds max pixel limit ({settings.max_image_pixels})."
        )
    if c < 1 or h < 4 or w < 4:
        raise ImageIngestionError(
            f"Invalid dimensions (T={t}, C={c}, H={h}, W={w}) in '{label}'. Minimum spatial size is 4x4."
        )
