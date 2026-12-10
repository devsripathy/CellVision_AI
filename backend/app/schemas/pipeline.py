"""Request and response schemas for pipeline execution and analysis sessions."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class PreprocessingConfigSchema(BaseModel):
    channel_index: int = Field(default=0, ge=0)
    convert_rgb_to_luminance: bool = False
    background_method: Literal["none", "gaussian", "tophat", "rolling_ball"] = "tophat"
    background_radius: int = Field(default=25, ge=1, le=200)
    gaussian_sigma: float = Field(default=1.0, ge=0.0, le=20.0)
    median_radius: int = Field(default=0, ge=0, le=15)
    denoise_method: Literal["none", "bilateral", "nlm"] = "none"
    normalization: Literal["none", "minmax", "percentile", "zscore"] = "percentile"
    percentile_low: float = Field(default=0.5, ge=0.0, le=99.0)
    percentile_high: float = Field(default=99.8, ge=1.0, le=100.0)
    apply_clahe: bool = False
    clahe_clip_limit: float = Field(default=0.02, gt=0.0, le=0.5)


class SegmentationConfigSchema(BaseModel):
    method: Literal["otsu", "adaptive", "watershed"] = "watershed"
    threshold_scale: float = Field(default=1.0, gt=0.0, le=5.0)
    adaptive_block_size: int = Field(default=35, ge=3)
    adaptive_offset: float = -0.02
    opening_radius: int = Field(default=1, ge=0, le=15)
    closing_radius: int = Field(default=1, ge=0, le=15)
    min_object_area: int = Field(default=20, ge=1)
    max_hole_area: int = Field(default=64, ge=0)
    watershed_min_distance: int = Field(default=8, ge=1)
    clear_border: bool = False


class TrackingConfigSchema(BaseModel):
    method: Literal["trackpy", "nearest_neighbor"] = "trackpy"
    search_range_px: float = Field(default=25.0, gt=0.0, le=500.0)
    memory_frames: int = Field(default=2, ge=0, le=20)
    min_track_length: int = Field(default=2, ge=1)
    pixel_size_um: float | None = Field(default=None, gt=0.0)
    frame_interval_s: float | None = Field(default=None, gt=0.0)


class PipelineRunRequest(BaseModel):
    preprocessing: PreprocessingConfigSchema = Field(default_factory=PreprocessingConfigSchema)
    segmentation: SegmentationConfigSchema = Field(default_factory=SegmentationConfigSchema)
    tracking: TrackingConfigSchema = Field(default_factory=TrackingConfigSchema)


class LoadDatasetRequest(BaseModel):
    dataset_id: str = "synthetic_benchmark"
    max_frames: int | None = Field(default=None, ge=1, le=500)


class ValidationRequest(BaseModel):
    methods: list[Literal["otsu", "adaptive", "watershed"]] = Field(
        default_factory=lambda: ["otsu", "adaptive", "watershed"]
    )
    preprocessing: PreprocessingConfigSchema | None = None
    segmentation: SegmentationConfigSchema | None = None
    tracking: TrackingConfigSchema | None = None


class CTCVerifyFrameRequest(BaseModel):
    dataset_name: str = "Fluo-N2DH-SIM+"
    sequence: str = "01"
    frame_index: int = Field(default=0, ge=0)
    annotation_tier: Literal["GT", "ST"] = "GT"
    method: Literal["otsu", "adaptive", "watershed"] = "otsu"


class CTCOfficialEvalRequest(BaseModel):
    dataset_name: str = "Fluo-N2DH-SIM+"
    sequence: str = "01"
    method: Literal["otsu", "adaptive", "watershed"] = "otsu"

