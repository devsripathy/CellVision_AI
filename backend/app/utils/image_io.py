"""Image encoding and visualization rendering helpers.

Important: Display normalization functions here only convert scientific arrays
to 8-bit PNGs for visual inspection. Quantitative measurements must always
operate on the original floating-point or raw integer intensity arrays.
"""

from __future__ import annotations

import base64
import io
from typing import Iterable

import cv2
import numpy as np
from PIL import Image


def normalize_for_display(image: np.ndarray, low_pct: float = 0.5, high_pct: float = 99.5) -> np.ndarray:
    """Convert an arbitrary 2D numeric array into a uint8 contrast-scaled image for display."""
    arr = np.asarray(image, dtype=np.float64)
    if arr.size == 0:
        return np.zeros((1, 1), dtype=np.uint8)
    finite_mask = np.isfinite(arr)
    if not np.any(finite_mask):
        return np.zeros(arr.shape[:2], dtype=np.uint8)

    finite_vals = arr[finite_mask]
    lo = float(np.percentile(finite_vals, low_pct))
    hi = float(np.percentile(finite_vals, high_pct))
    if hi <= lo:
        lo = float(np.min(finite_vals))
        hi = float(np.max(finite_vals))
    if hi <= lo:
        return np.zeros(arr.shape[:2], dtype=np.uint8)

    scaled = np.clip((arr - lo) / (hi - lo), 0.0, 1.0)
    return (scaled * 255.0).astype(np.uint8)


def gray_to_png_base64(image: np.ndarray, colormap: str = "gray") -> str:
    """Render a 2D image to a base64-encoded PNG data URL."""
    disp = normalize_for_display(image)
    if colormap == "green":
        rgb = np.zeros((*disp.shape, 3), dtype=np.uint8)
        rgb[..., 1] = disp
        rgb[..., 0] = (disp * 0.12).astype(np.uint8)
        rgb[..., 2] = (disp * 0.25).astype(np.uint8)
        pil_img = Image.fromarray(rgb, mode="RGB")
    elif colormap == "viridis":
        bgr = cv2.applyColorMap(disp, cv2.COLORMAP_VIRIDIS)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        pil_img = Image.fromarray(rgb, mode="RGB")
    else:
        pil_img = Image.fromarray(disp, mode="L")

    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def rgb_to_png_base64(rgb_image: np.ndarray) -> str:
    """Encode an HxWx3 uint8 RGB array as a PNG data URL."""
    arr = np.asarray(rgb_image, dtype=np.uint8)
    pil_img = Image.fromarray(arr, mode="RGB")
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def label_palette(num_labels: int) -> np.ndarray:
    """Generate deterministic, high-contrast RGB colors for instance labels."""
    rng = np.random.default_rng(42)
    colors = rng.integers(70, 255, size=(max(num_labels + 1, 2), 3), dtype=np.uint8)
    colors[0] = np.array([0, 0, 0], dtype=np.uint8)
    return colors


def render_segmentation_overlay(
    gray_image: np.ndarray,
    label_map: np.ndarray,
    alpha: float = 0.42,
) -> np.ndarray:
    """Create an RGB overlay combining grayscale fluorescence with colored instance fills and contours."""
    base_u8 = normalize_for_display(gray_image)
    rgb = np.stack([base_u8, base_u8, base_u8], axis=-1).astype(np.float32)

    labels = np.asarray(label_map, dtype=np.int32)
    max_lbl = int(labels.max()) if labels.size > 0 else 0
    if max_lbl > 0:
        palette = label_palette(max_lbl).astype(np.float32)
        fg = labels > 0
        colored = palette[labels]
        rgb[fg] = (1.0 - alpha) * rgb[fg] + alpha * colored[fg]

        # Crisp 1-pixel instance boundaries
        padded = np.pad(labels, 1, mode="edge")
        boundary = (
            (labels != padded[:-2, 1:-1])
            | (labels != padded[2:, 1:-1])
            | (labels != padded[1:-1, :-2])
            | (labels != padded[1:-1, 2:])
        ) & fg
        rgb[boundary] = np.array([255.0, 240.0, 120.0], dtype=np.float32)

    return np.clip(rgb, 0, 255).astype(np.uint8)


def render_tracking_overlay(
    gray_image: np.ndarray,
    frame_index: int,
    tracks_rows: Iterable[dict],
    tail_length: int = 15,
) -> np.ndarray:
    """Render trajectory tails and labeled object markers onto a grayscale microscopy frame."""
    base_u8 = normalize_for_display(gray_image)
    canvas = np.stack([base_u8, base_u8, base_u8], axis=-1)

    rows = list(tracks_rows)
    if not rows:
        return canvas

    # Group points by track_id up to current frame
    by_track: dict[int, list[dict]] = {}
    max_tid = 0
    for row in rows:
        f = int(row["frame"])
        if f <= frame_index:
            tid = int(row["track_id"])
            max_tid = max(max_tid, tid)
            by_track.setdefault(tid, []).append(row)

    palette = label_palette(max(max_tid, 1))

    for tid, pts in by_track.items():
        pts.sort(key=lambda r: int(r["frame"]))
        recent = [p for p in pts if int(p["frame"]) >= frame_index - tail_length]
        color = tuple(int(c) for c in palette[tid % len(palette)])

        if len(recent) >= 2:
            coords = np.array(
                [[int(round(p["centroid_x"])), int(round(p["centroid_y"]))] for p in recent],
                dtype=np.int32,
            )
            cv2.polylines(canvas, [coords], isClosed=False, color=color, thickness=2, lineType=cv2.LINE_AA)

        # Draw marker if observed in current frame
        current_pts = [p for p in pts if int(p["frame"]) == frame_index]
        for cur in current_pts:
            cx = int(round(cur["centroid_x"]))
            cy = int(round(cur["centroid_y"]))
            cv2.circle(canvas, (cx, cy), 5, color, thickness=2, lineType=cv2.LINE_AA)
            cv2.putText(
                canvas,
                f"T{tid}",
                (cx + 7, max(12, cy - 5)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.4,
                color,
                1,
                cv2.LINE_AA,
            )

    return canvas
