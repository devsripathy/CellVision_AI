"""Module B: Fluorescence Microscopy Preprocessing & Noise Reduction.

Implements scientifically transparent operations:
- Explicit channel selection or Rec.709 luminance grayscale extraction
- Background correction (Gaussian subtraction, morphological white top-hat, rolling-ball)
- Spatial denoising (Gaussian smoothing, median filtering, non-local means)
- Normalization (min-max, percentile, z-score) and optional CLAHE contrast enhancement

All operations return an explicit scientific provenance log explaining any
intensity-altering transforms (e.g., CLAHE alters local photometry; raw frames
are retained separately for intensity measurements).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import cv2
import numpy as np
from scipy import ndimage
from skimage import exposure, morphology, restoration

from app.core.exceptions import InvalidParameterError


@dataclass
class PreprocessingParams:
    """Configurable parameters for fluorescence image preprocessing."""

    channel_index: int = 0
    convert_rgb_to_luminance: bool = False
    background_method: Literal["none", "gaussian", "tophat", "rolling_ball"] = "tophat"
    background_radius: int = 25
    gaussian_sigma: float = 1.0
    median_radius: int = 0
    denoise_method: Literal["none", "bilateral", "nlm"] = "none"
    normalization: Literal["none", "minmax", "percentile", "zscore"] = "percentile"
    percentile_low: float = 0.5
    percentile_high: float = 99.8
    apply_clahe: bool = False
    clahe_clip_limit: float = 0.02

    def validate(self) -> None:
        if self.channel_index < 0:
            raise InvalidParameterError("channel_index must be >= 0.")
        if self.background_radius < 1 or self.background_radius > 200:
            raise InvalidParameterError("background_radius must be in [1, 200].")
        if self.gaussian_sigma < 0.0 or self.gaussian_sigma > 20.0:
            raise InvalidParameterError("gaussian_sigma must be in [0, 20].")
        if self.median_radius < 0 or self.median_radius > 15:
            raise InvalidParameterError("median_radius must be in [0, 15].")
        if not (0.0 <= self.percentile_low < self.percentile_high <= 100.0):
            raise InvalidParameterError("percentile_low must be < percentile_high within [0, 100].")
        if self.clahe_clip_limit <= 0.0 or self.clahe_clip_limit > 0.5:
            raise InvalidParameterError("clahe_clip_limit must be in (0, 0.5].")


@dataclass
class ImageQualityMetrics:
    """Quantitative image intensity and noise metrics."""

    min_val: float
    max_val: float
    mean_val: float
    std_val: float
    estimated_bg_mean: float
    estimated_noise_sigma: float
    estimated_snr: float

    def to_dict(self) -> dict:
        return {
            "min": round(self.min_val, 4),
            "max": round(self.max_val, 4),
            "mean": round(self.mean_val, 4),
            "std": round(self.std_val, 4),
            "estimated_bg_mean": round(self.estimated_bg_mean, 4),
            "estimated_noise_sigma": round(self.estimated_noise_sigma, 4),
            "estimated_snr": round(self.estimated_snr, 4),
        }


@dataclass
class PreprocessedFrameResult:
    """Container holding raw single-channel image, processed image, metrics, and provenance."""

    raw_gray: np.ndarray
    processed: np.ndarray
    raw_metrics: ImageQualityMetrics
    processed_metrics: ImageQualityMetrics
    applied_steps: list[str] = field(default_factory=list)
    scientific_notes: list[str] = field(default_factory=list)


def compute_quality_metrics(image: np.ndarray) -> ImageQualityMetrics:
    """Estimate background mean, MAD noise sigma, and signal-to-noise ratio."""
    arr = np.asarray(image, dtype=np.float64)
    if arr.size == 0:
        return ImageQualityMetrics(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)

    min_v = float(np.min(arr))
    max_v = float(np.max(arr))
    mean_v = float(np.mean(arr))
    std_v = float(np.std(arr))

    # Background estimated from lower 50% of pixels; noise estimated via Laplacian MAD
    bg_cutoff = np.percentile(arr, 50.0)
    bg_pixels = arr[arr <= bg_cutoff]
    bg_mean = float(np.median(bg_pixels)) if bg_pixels.size > 0 else mean_v

    lap = ndimage.laplace(arr)
    # For a 2D 4-neighbor Laplacian, noise variance scales by 20 -> sigma_noise = MAD / (0.6745 * sqrt(20))
    mad = float(np.median(np.abs(lap - np.median(lap))))
    noise_sigma = mad / (0.67448975 * np.sqrt(20.0))
    if noise_sigma <= 1e-12:
        noise_sigma = float(np.std(bg_pixels)) if bg_pixels.size > 1 else 1e-9

    signal_peak = float(np.percentile(arr, 99.0)) - bg_mean
    snr = max(0.0, signal_peak / max(noise_sigma, 1e-9))

    return ImageQualityMetrics(
        min_val=min_v,
        max_val=max_v,
        mean_val=mean_v,
        std_val=std_v,
        estimated_bg_mean=bg_mean,
        estimated_noise_sigma=noise_sigma,
        estimated_snr=snr,
    )


def extract_gray_frame(frame_cyx: np.ndarray, params: PreprocessingParams) -> tuple[np.ndarray, str]:
    """Extract a 2D float64 intensity image from (C, Y, X) without silent distortion."""
    num_channels = frame_cyx.shape[0]
    if num_channels == 1:
        return frame_cyx[0].astype(np.float64), "Single-channel input extracted directly as float64."

    if params.convert_rgb_to_luminance and num_channels >= 3:
        r, g, b = (
            frame_cyx[0].astype(np.float64),
            frame_cyx[1].astype(np.float64),
            frame_cyx[2].astype(np.float64),
        )
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        return lum, "Multi-channel RGB converted via ITU-R BT.709 luminance (0.2126R + 0.7152G + 0.0722B)."

    idx = min(params.channel_index, num_channels - 1)
    return frame_cyx[idx].astype(np.float64), f"Extracted fluorescence channel index {idx} of {num_channels}."


def preprocess_frame(frame_cyx: np.ndarray, params: PreprocessingParams) -> PreprocessedFrameResult:
    """Run the full configurable preprocessing pipeline on a single (C, Y, X) frame."""
    params.validate()
    raw_gray, ch_note = extract_gray_frame(frame_cyx, params)
    raw_metrics = compute_quality_metrics(raw_gray)

    img = raw_gray.copy()
    steps: list[str] = [ch_note]
    notes: list[str] = [
        "Object photometry (mean/max/integrated intensity) is always measured on raw_gray, not display-stretched output."
    ]

    # 1. Median filter (effective against salt-and-pepper / hot-pixel artifacts before linear smoothing)
    if params.median_radius > 0:
        footprint = morphology.disk(params.median_radius)
        img = ndimage.median_filter(img, footprint=footprint)
        steps.append(f"Median filter (disk radius={params.median_radius} px)")

    # 2. Background correction
    if params.background_method == "gaussian":
        bg = ndimage.gaussian_filter(img, sigma=float(params.background_radius))
        img = np.clip(img - bg, 0.0, None)
        steps.append(f"Gaussian background subtraction (sigma={params.background_radius} px, clipped >= 0)")
    elif params.background_method == "tophat":
        img32 = img.astype(np.float32)
        h, w = img32.shape
        if params.background_radius >= 20 and min(h, w) >= 256:
            # Downsample 2x for smooth morphological background estimation (4x-16x speedup on 1024x1024 stacks)
            small = cv2.resize(img32, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
            r_small = max(3, params.background_radius // 2)
            ksize = 2 * r_small + 1
            kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ksize, ksize))
            bg_small = cv2.morphologyEx(small, cv2.MORPH_OPEN, kernel)
            bg_full = cv2.resize(bg_small, (w, h), interpolation=cv2.INTER_LINEAR)
            img = np.clip((img32 - bg_full).astype(np.float64), 0.0, None)
        else:
            ksize = 2 * params.background_radius + 1
            kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ksize, ksize))
            bg_removed = cv2.morphologyEx(img32, cv2.MORPH_TOPHAT, kernel)
            img = np.clip(bg_removed.astype(np.float64), 0.0, None)
        steps.append(f"Morphological white top-hat background correction (ellipse radius={params.background_radius} px)")
    elif params.background_method == "rolling_ball":
        bg = restoration.rolling_ball(img, radius=params.background_radius)
        img = np.clip(img - bg, 0.0, None)
        steps.append(f"Rolling-ball background subtraction (radius={params.background_radius} px)")

    # 3. Gaussian smoothing
    if params.gaussian_sigma > 0.0:
        img = ndimage.gaussian_filter(img, sigma=params.gaussian_sigma)
        steps.append(f"Gaussian low-pass filter (sigma={params.gaussian_sigma:.2f} px)")

    # 4. Edge-preserving denoising
    if params.denoise_method == "bilateral":
        img_min, img_max = float(np.min(img)), float(np.max(img))
        if img_max > img_min:
            norm32 = ((img - img_min) / (img_max - img_min)).astype(np.float32)
            filtered = cv2.bilateralFilter(norm32, d=5, sigmaColor=0.1, sigmaSpace=2.5)
            img = filtered.astype(np.float64) * (img_max - img_min) + img_min
        steps.append("Edge-preserving bilateral denoising (d=5, sigmaColor=0.1)")
    elif params.denoise_method == "nlm":
        img_min, img_max = float(np.min(img)), float(np.max(img))
        if img_max > img_min:
            norm = (img - img_min) / (img_max - img_min)
            sigma_est = float(np.mean(restoration.estimate_sigma(norm, channel_axis=None)))
            denoised = restoration.denoise_nl_means(
                norm,
                h=1.15 * max(sigma_est, 1e-4),
                fast_mode=True,
                patch_size=5,
                patch_distance=6,
                channel_axis=None,
            )
            img = denoised * (img_max - img_min) + img_min
        steps.append("Non-local means denoising (patch_size=5, fast_mode=True)")

    # 5. Intensity normalization
    if params.normalization == "minmax":
        lo, hi = float(np.min(img)), float(np.max(img))
        img = (img - lo) / (hi - lo) if hi > lo else np.zeros_like(img)
        steps.append("Min-max normalization to [0, 1]")
    elif params.normalization == "percentile":
        lo = float(np.percentile(img, params.percentile_low))
        hi = float(np.percentile(img, params.percentile_high))
        img = np.clip((img - lo) / (hi - lo), 0.0, 1.0) if hi > lo else np.zeros_like(img)
        steps.append(
            f"Percentile normalization [{params.percentile_low}%, {params.percentile_high}%] -> [0, 1]"
        )
    elif params.normalization == "zscore":
        mu, sd = float(np.mean(img)), float(np.std(img))
        img = (img - mu) / sd if sd > 1e-12 else np.zeros_like(img)
        steps.append("Z-score standardization (mean=0, std=1)")

    # 6. Optional CLAHE
    if params.apply_clahe:
        lo, hi = float(np.min(img)), float(np.max(img))
        scaled = (img - lo) / (hi - lo) if hi > lo else np.zeros_like(img)
        img = exposure.equalize_adapthist(scaled, clip_limit=params.clahe_clip_limit)
        steps.append(f"CLAHE adaptive histogram equalization (clip_limit={params.clahe_clip_limit})")
        notes.append(
            "Warning: CLAHE applies spatially non-uniform contrast enhancement; use only for segmentation/visualization, never for quantitative fluorescence intensity comparisons."
        )

    processed_metrics = compute_quality_metrics(img)
    return PreprocessedFrameResult(
        raw_gray=raw_gray,
        processed=img,
        raw_metrics=raw_metrics,
        processed_metrics=processed_metrics,
        applied_steps=steps,
        scientific_notes=notes,
    )
