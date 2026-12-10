import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

const mockSession = {
  session_id: "test123",
  metadata: {
    source_name: "Synthetic Test Sequence",
    modality: "Synthetic 16-bit Fluorescence",
    num_frames: 3,
    num_channels: 1,
    height: 128,
    width: 128,
    dtype: "uint16",
    axis_interpretation: "TYX",
    intensity_min: 100,
    intensity_max: 2500,
    intensity_mean: 420,
    pixel_size_um: null,
    frame_interval_s: null,
    has_ground_truth_masks: true,
    has_ground_truth_tracks: true,
    is_synthetic: true,
    license_info: "MIT",
    warnings: [],
  },
  config: {
    preprocessing: {
      channel_index: 0,
      convert_rgb_to_luminance: false,
      background_method: "tophat",
      background_radius: 25,
      gaussian_sigma: 1.0,
      median_radius: 0,
      denoise_method: "none",
      normalization: "percentile",
      percentile_low: 0.5,
      percentile_high: 99.8,
      apply_clahe: false,
      clahe_clip_limit: 0.02,
    },
    segmentation: {
      method: "watershed",
      threshold_scale: 1.0,
      adaptive_block_size: 35,
      adaptive_offset: -0.02,
      opening_radius: 1,
      closing_radius: 1,
      min_object_area: 20,
      max_hole_area: 64,
      watershed_min_distance: 8,
      clear_border: false,
    },
    tracking: {
      method: "trackpy",
      search_range_px: 25,
      memory_frames: 2,
      min_track_length: 2,
      pixel_size_um: null,
      frame_interval_s: null,
    },
  },
  runtime_ms: 42.5,
  total_detections: 12,
  track_summaries: [],
  track_points: [],
  analysis: {
    units: {
      spatial: "pixels",
      temporal: "frames",
      speed: "px/frame",
      calibrated_spatial: "False",
      calibrated_temporal: "False",
    },
    summary: {
      total_frames: 3,
      total_detections: 12,
      mean_objects_per_frame: 4,
      mean_object_area_px: 120,
      mean_fluorescence_intensity: 850,
      total_tracks: 4,
      mean_step_displacement_px: 2.1,
      median_step_displacement_px: 2.0,
      mean_track_speed_px_per_frame: 2.1,
      mean_track_duration_frames: 3,
      gap_events_bridged: 0,
    },
    frame_series: [],
    displacement_histogram: [],
    velocity_histogram: [],
    msd_curve: [],
  },
};

describe("CellVision AI Dashboard", () => {
  it("renders all 9 navigation sections and loads initial backend session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/datasets/load")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSession) });
        }
        if (url.includes("/datasets")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ datasets: [] }) });
        }
        if (url.includes("/benchmarks/saved")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ available: false, benchmarks: [] }) });
        }
        if (url.includes("/ctc/available")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                official_evaluator: { package: "py-ctcmetrics", repository: "", metrics_supported: ["DET", "SEG", "TRA"], available: true },
                datasets: [],
              }),
          });
        }
        if (url.includes("/detections")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 0, detections: [] }) });
        }
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              frame: 0,
              original_image_b64: "data:image/png;base64,AA==",
              preprocessed_image_b64: "data:image/png;base64,AA==",
              segmentation_mask_b64: "data:image/png;base64,AA==",
              segmentation_overlay_b64: "data:image/png;base64,AA==",
              tracking_overlay_b64: "data:image/png;base64,AA==",
              raw_metrics: { min: 0, max: 1, mean: 0.5, std: 0.1, estimated_bg_mean: 0.1, estimated_noise_sigma: 0.01, estimated_snr: 10 },
              processed_metrics: { min: 0, max: 1, mean: 0.5, std: 0.1, estimated_bg_mean: 0.1, estimated_noise_sigma: 0.01, estimated_snr: 10 },
              applied_steps: [],
              scientific_notes: [],
              segmentation_summary: { method: "watershed", num_objects: 4, threshold_value: 0.4 },
              intensity_histogram: [],
              frame_detections: [],
            }),
        });
      })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/CellVision AI — Automated Fluorescence Object Segmentation/i)).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: /1\. Overview/i })).toBeInTheDocument();
    expect(screen.getByText("2. Dataset Explorer")).toBeInTheDocument();
    expect(screen.getByText("3. Original Image Viewer")).toBeInTheDocument();
    expect(screen.getByText("4. Preprocessing Comparison")).toBeInTheDocument();
    expect(screen.getByText("5. Segmentation Visualisation")).toBeInTheDocument();
    expect(screen.getByText("6. Object Detection Table")).toBeInTheDocument();
    expect(screen.getByText("7. Tracking Visualisation")).toBeInTheDocument();
    expect(screen.getByText("8. Movement Analysis")).toBeInTheDocument();
    expect(screen.getByText("9. Validation & Export Centre")).toBeInTheDocument();
  });
});
