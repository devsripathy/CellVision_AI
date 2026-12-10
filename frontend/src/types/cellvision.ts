export type ExperimentMode = "guided" | "advanced";

export type ThemeMode = "light" | "dark";

export interface DatasetCatalogItem {
  id: string;
  name: string;
  category: string;
  dataset_kind?: "built_in_synthetic" | "public_real" | "public_simulated";
  organism_sample?: string;
  modality: string;
  is_synthetic: boolean;
  available_locally: boolean;
  num_frames: number | null;
  dimensions: string;
  bit_depth?: string;
  pixel_size_um?: number | null;
  frame_interval_s?: number | null;
  ground_truth: string;
  source: string;
  citation?: string;
  license: string;
}

export interface DatasetPreviewResponse {
  dataset_id: string;
  preview_image_b64: string;
  metadata: DatasetMetadata;
  catalog_info: DatasetCatalogItem | null;
}


export interface PreprocessingConfig {
  channel_index: number;
  convert_rgb_to_luminance: boolean;
  background_method: "none" | "gaussian" | "tophat" | "rolling_ball";
  background_radius: number;
  gaussian_sigma: number;
  median_radius: number;
  denoise_method: "none" | "bilateral" | "nlm";
  normalization: "none" | "minmax" | "percentile" | "zscore";
  percentile_low: number;
  percentile_high: number;
  apply_clahe: boolean;
  clahe_clip_limit: number;
}

export interface SegmentationConfig {
  method: "otsu" | "adaptive" | "watershed";
  threshold_scale: number;
  adaptive_block_size: number;
  adaptive_offset: number;
  opening_radius: number;
  closing_radius: number;
  min_object_area: number;
  max_hole_area: number;
  watershed_min_distance: number;
  clear_border: boolean;
}

export interface TrackingConfig {
  method: "trackpy" | "nearest_neighbor";
  search_range_px: number;
  memory_frames: number;
  min_track_length: number;
  pixel_size_um: number | null;
  frame_interval_s: number | null;
}

export interface DatasetMetadata {
  source_name: string;
  modality: string;
  num_frames: number;
  num_channels: number;
  height: number;
  width: number;
  dtype: string;
  axis_interpretation: string;
  intensity_min: number;
  intensity_max: number;
  intensity_mean: number;
  pixel_size_um: number | null;
  frame_interval_s: number | null;
  has_ground_truth_masks: boolean;
  has_ground_truth_tracks: boolean;
  is_synthetic: boolean;
  license_info: string;
  warnings: string[];
}

export interface DetectionRecord {
  frame: number;
  object_id: number;
  centroid_x: number;
  centroid_y: number;
  area_px: number;
  bbox_min_row: number;
  bbox_min_col: number;
  bbox_max_row: number;
  bbox_max_col: number;
  mean_intensity: number;
  max_intensity: number;
  min_intensity: number;
  integrated_intensity: number;
  perimeter_px: number;
  circularity: number;
  eccentricity: number;
  solidity: number;
  major_axis_length_px: number;
  minor_axis_length_px: number;
}

export interface TrackPointRecord {
  track_id: number;
  frame: number;
  object_id: number;
  centroid_x: number;
  centroid_y: number;
  dx_px: number;
  dy_px: number;
  displacement_px: number;
  cumulative_distance_px: number;
  delta_frames: number;
  speed_px_per_frame: number;
  after_gap: boolean;
  area_px: number;
  mean_intensity: number;
  displacement_um: number | null;
  speed_um_per_s: number | null;
}

export interface TrackSummaryRecord {
  track_id: number;
  start_frame: number;
  end_frame: number;
  observed_frames: number;
  span_frames: number;
  missing_frames: number;
  total_distance_px: number;
  net_displacement_px: number;
  confinement_ratio: number;
  mean_speed_px_per_frame: number;
  max_speed_px_per_frame: number;
  mean_area_px: number;
  mean_intensity: number;
  total_distance_um: number | null;
  net_displacement_um: number | null;
  mean_speed_um_per_s: number | null;
  duration_s: number | null;
}

export interface FrameSeriesPoint {
  frame: number;
  object_count: number;
  mean_area_px: number;
  std_area_px: number;
  mean_intensity: number;
  std_intensity: number;
  mean_displacement_px: number;
  mean_speed_px_per_frame: number;
}

export interface HistogramBin {
  bin_label: string;
  bin_start: number;
  bin_end: number;
  count: number;
}

export interface MsdPoint {
  lag_frames: number;
  msd_px2: number;
  std_px2: number;
  num_pairs: number;
}

export interface QuantitativeAnalysis {
  units: {
    spatial: string;
    temporal: string;
    speed: string;
    calibrated_spatial: string;
    calibrated_temporal: string;
  };
  summary: {
    total_frames: number;
    total_detections: number;
    mean_objects_per_frame: number;
    mean_object_area_px: number;
    mean_fluorescence_intensity: number;
    total_tracks: number;
    mean_step_displacement_px: number;
    median_step_displacement_px: number;
    mean_track_speed_px_per_frame: number;
    mean_track_duration_frames: number;
    gap_events_bridged: number;
  };
  frame_series: FrameSeriesPoint[];
  displacement_histogram: HistogramBin[];
  velocity_histogram: HistogramBin[];
  msd_curve: MsdPoint[];
}

export interface StageTimingsMs {
  preprocessing_ms: number;
  segmentation_ms: number;
  detection_ms: number;
  tracking_ms: number;
  analysis_ms: number;
}

export interface AnalysisSessionData {
  session_id: string;
  software_version?: string;
  executed_at?: string;
  metadata: DatasetMetadata;
  config: {
    preprocessing: PreprocessingConfig;
    segmentation: SegmentationConfig;
    tracking: TrackingConfig;
  };
  runtime_ms: number;
  stage_timings_ms?: StageTimingsMs;
  total_detections: number;
  track_summaries: TrackSummaryRecord[];
  track_points: TrackPointRecord[];
  analysis: QuantitativeAnalysis;
}

export interface ImageQualityMetrics {
  min: number;
  max: number;
  mean: number;
  std: number;
  estimated_bg_mean: number;
  estimated_noise_sigma: number;
  estimated_snr: number;
}

export interface FrameVisuals {
  frame: number;
  original_image_b64: string;
  preprocessed_image_b64: string;
  segmentation_mask_b64: string;
  segmentation_overlay_b64: string;
  tracking_overlay_b64: string;
  raw_metrics: ImageQualityMetrics;
  processed_metrics: ImageQualityMetrics;
  applied_steps: string[];
  scientific_notes: string[];
  segmentation_summary: {
    method: string;
    num_objects: number;
    threshold_value: number | null;
    segmented_area_px?: number;
    segmented_area_pct?: number;
  };
  intensity_histogram: { bin: string; count: number }[];
  frame_detections: DetectionRecord[];
}

export interface ValidationComparisonEntry {
  method: string;
  preprocessing_time_ms: number;
  segmentation_detection_time_ms: number;
  tracking_time_ms: number;
  total_pipeline_time_ms: number;
  total_detections: number;
  total_tracks: number;
  semantic_metrics: {
    iou: number;
    dice: number;
    precision: number;
    recall: number;
    pixel_accuracy: number;
    tp_px: number;
    fp_px: number;
    fn_px: number;
  } | null;
  instance_metrics: {
    object_precision: number;
    object_recall: number;
    object_f1: number;
    mean_matched_iou: number;
    gt_count?: number;
    pred_count?: number;
    mean_gt_count_per_frame?: number;
    mean_pred_count_per_frame?: number;
  } | null;
  tracking_metrics: {
    ground_truth_available: boolean;
    message?: string;
    mota?: number;
    precision?: number;
    recall?: number;
    id_switches?: number;
    mean_track_completeness?: number;
  };
}

export interface ValidationBenchmarkResult {
  dataset_name: string;
  is_synthetic: boolean;
  dataset_dimensions: {
    num_frames: number;
    num_channels: number;
    height: number;
    width: number;
  };
  ground_truth_masks_available: boolean;
  ground_truth_tracks_available: boolean;
  comparisons: ValidationComparisonEntry[];
  limitations: string[];
}

export interface CTCTargetDataset {
  dataset_name: string;
  sequence: string;
  num_frames: number;
  dimensions: string;
  dtype: string;
  gt_seg_frames: number[];
  st_seg_frames: number[];
  has_gt_tra: boolean;
}

export interface CTCAvailableResponse {
  official_evaluator: {
    package: string;
    repository: string;
    metrics_supported: string[];
    available: boolean;
  };
  datasets: CTCTargetDataset[];
}

export interface CTCFrameVerificationResult {
  verification_id: string;
  dataset: string;
  sequence: string;
  frame_index: number;
  annotation_tier: "GT" | "ST";
  segmentation_method: "otsu" | "adaptive" | "watershed";
  input_files: {
    microscopy_frame: string;
    ground_truth_mask: string;
  };
  validation_audit: {
    all_checks_passed: boolean;
    checks: { check: string; passed: boolean; detail: string }[];
    warnings: string[];
    conventions: {
      background_label: number;
      foreground_rule: string;
      gt_instance_count: number;
      pred_instance_count: number;
    };
  };
  binary_metrics: {
    tp_px: number;
    fp_px: number;
    fn_px: number;
    tn_px: number;
    total_px: number;
    gt_foreground_px: number;
    pred_foreground_px: number;
    iou: number;
    dice: number;
    precision: number;
    recall: number;
    pixel_accuracy: number;
  };
  instance_metrics: {
    object_precision: number;
    object_recall: number;
    object_f1: number;
    mean_matched_iou: number;
    gt_count: number;
    pred_count: number;
    matched_count: number;
  };
  metric_scope_note: string;
  images_b64: {
    original: string;
    ground_truth: string;
    predicted: string;
    overlay_tp_fp_fn: string;
  };
}

export interface CTCOfficialEvaluationResult {
  evaluator: string;
  dataset: string;
  sequence: string;
  method: "otsu" | "adaptive" | "watershed";
  gt_directory: string;
  format_valid: boolean;
  pipeline_stats: {
    num_frames: number;
    num_detections: number;
    num_ctc_tracklets: number;
  };
  official_ctc_metrics: {
    DET?: number;
    SEG?: number;
    TRA?: number;
    OP_CSB?: number;
    OP_CTB?: number;
  };
}

