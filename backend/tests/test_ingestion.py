"""Tests for Module A: Image ingestion and validation."""

from __future__ import annotations

import io
import numpy as np
import pytest
import tifffile
from PIL import Image

from app.core.exceptions import ImageIngestionError
from app.services.ingestion import ingest_files


def _to_tiff_bytes(arr: np.ndarray, **kwargs) -> bytes:
    buf = io.BytesIO()
    tifffile.imwrite(buf, arr, **kwargs)
    return buf.getvalue()


def _to_png_bytes(arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="PNG")
    return buf.getvalue()


def _to_jpeg_bytes(arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="JPEG")
    return buf.getvalue()


def test_ingest_single_2d_tiff():
    arr = np.random.default_rng(1).integers(0, 4096, size=(64, 80), dtype=np.uint16)
    seq = ingest_files([("sample.tif", _to_tiff_bytes(arr))])
    assert seq.data.shape == (1, 1, 64, 80)
    assert seq.dtype_name == "uint16"
    assert seq.num_frames == 1
    assert seq.num_channels == 1


def test_ingest_lzw_compressed_tiff():
    arr = np.random.default_rng(11).integers(0, 4096, size=(48, 48), dtype=np.uint16)
    seq = ingest_files([("lzw.tif", _to_tiff_bytes(arr, compression="lzw"))])
    assert seq.data.shape == (1, 1, 48, 48)
    assert np.array_equal(seq.data[0, 0], arr)


def test_ingest_multipage_tiff_timelapse():
    arr = np.random.default_rng(2).integers(0, 255, size=(6, 48, 48), dtype=np.uint8)
    raw = _to_tiff_bytes(arr, imagej=True, metadata={"axes": "TYX"})
    seq = ingest_files([("stack.tif", raw)])
    assert seq.data.shape == (6, 1, 48, 48)
    assert seq.num_frames == 6


def test_ingest_multichannel_png_and_jpeg():
    rgb = np.random.default_rng(3).integers(0, 255, size=(40, 50, 3), dtype=np.uint8)
    seq_png = ingest_files([("rgb.png", _to_png_bytes(rgb))])
    seq_jpg = ingest_files([("rgb.jpg", _to_jpeg_bytes(rgb))])
    assert seq_png.data.shape == (1, 3, 40, 50)
    assert seq_jpg.data.shape == (1, 3, 40, 50)


def test_ingest_ordered_sequence_natural_sort():
    f1 = ("frame_2.png", _to_png_bytes(np.full((32, 32), 20, dtype=np.uint8)))
    f2 = ("frame_10.png", _to_png_bytes(np.full((32, 32), 100, dtype=np.uint8)))
    f0 = ("frame_1.png", _to_png_bytes(np.full((32, 32), 10, dtype=np.uint8)))
    seq = ingest_files([f1, f2, f0])
    assert seq.num_frames == 3
    assert float(seq.data[0, 0, 0, 0]) == 10.0
    assert float(seq.data[1, 0, 0, 0]) == 20.0
    assert float(seq.data[2, 0, 0, 0]) == 100.0


def test_reject_empty_and_corrupted_files():
    with pytest.raises(ImageIngestionError, match="empty"):
        ingest_files([("empty.tif", b"")])

    with pytest.raises(ImageIngestionError, match="Failed to decode"):
        ingest_files([("corrupt.tif", b"not_a_real_tiff_header_12345")])

    with pytest.raises(ImageIngestionError, match="Failed to decode"):
        ingest_files([("corrupt.png", b"bad_png_bytes")])

    with pytest.raises(ImageIngestionError, match="Unsupported file format"):
        ingest_files([("notes.txt", b"hello")])


def test_reject_nan_only_and_dimension_mismatch():
    nan_arr = np.full((32, 32), np.nan, dtype=np.float32)
    with pytest.raises(ImageIngestionError, match="finite"):
        ingest_files([("nan.tif", _to_tiff_bytes(nan_arr))])

    f0 = ("t0.png", _to_png_bytes(np.zeros((32, 32), dtype=np.uint8)))
    f1 = ("t1.png", _to_png_bytes(np.zeros((32, 48), dtype=np.uint8)))
    with pytest.raises(ImageIngestionError, match="dimension mismatch"):
        ingest_files([f0, f1])


def test_large_image_handling_and_limit():
    # 1536x1536 single-channel image should succeed cleanly
    large = np.zeros((1, 1536, 1536), dtype=np.uint8)
    large[0, 500:520, 500:520] = 200
    seq = ingest_files([("large.tif", _to_tiff_bytes(large[0]))])
    assert seq.data.shape == (1, 1, 1536, 1536)

    # Image exceeding max_image_pixels (4096*4096) must be rejected cleanly
    oversized = np.zeros((4200, 4200), dtype=np.uint8)
    with pytest.raises(ImageIngestionError, match="exceeds max pixel limit"):
        ingest_files([("huge.tif", _to_tiff_bytes(oversized))])
