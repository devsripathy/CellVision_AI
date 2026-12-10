import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

const mockSession = {
  session_id: "test123",
  software_version: "1.0.0",
  executed_at: "2026-12-10T10:00:00Z",
  stage_timings_ms: {
    preprocessing_ms: 8.2,
    segmentation_ms: 14.5,
    detection_ms: 6.1,
    tracking_ms: 10.4,
    analysis_ms: 3.3,
  },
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
  total_detections: 1,
  track_summaries: [
    {
      track_id: 1,
      start_frame: 0,
      end_frame: 2,
      observed_frames: 3,
      span_frames: 3,
      missing_frames: 0,
      total_distance_px: 4.5,
      net_displacement_px: 4.1,
      confinement_ratio: 0.91,
      mean_speed_px_per_frame: 2.25,
      max_speed_px_per_frame: 2.5,
      mean_area_px: 120,
      mean_intensity: 850,
      total_distance_um: null,
      net_displacement_um: null,
      mean_speed_um_per_s: null,
      duration_s: null,
    },
  ],
  track_points: [
    {
      track_id: 1,
      frame: 0,
      object_id: 1,
      centroid_x: 32,
      centroid_y: 44,
      dx_px: 0,
      dy_px: 0,
      displacement_px: 0,
      cumulative_distance_px: 0,
      delta_frames: 0,
      speed_px_per_frame: 0,
      after_gap: false,
      area_px: 120,
      mean_intensity: 850,
      displacement_um: null,
      speed_um_per_s: null,
    },
  ],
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
      total_detections: 1,
      mean_objects_per_frame: 1,
      mean_object_area_px: 120,
      mean_fluorescence_intensity: 850,
      total_tracks: 1,
      mean_step_displacement_px: 2.1,
      median_step_displacement_px: 2.0,
      mean_track_speed_px_per_frame: 2.25,
      mean_track_duration_frames: 3,
      gap_events_bridged: 0,
    },
    frame_series: [],
    displacement_histogram: [],
    velocity_histogram: [],
    msd_curve: [],
  },
};

const mockCatalog = [
  {
    id: "synthetic_benchmark",
    name: "Synthetic Fluorescence Motility Benchmark",
    category: "Synthetic",
    dataset_kind: "built_in_synthetic",
    organism_sample: "Synthetic spherical vesicles / nuclei",
    modality: "Synthetic 16-bit Fluorescence",
    is_synthetic: true,
    available_locally: true,
    num_frames: 25,
    dimensions: "256x256",
    bit_depth: "16-bit (uint16)",
    pixel_size_um: null,
    frame_interval_s: null,
    ground_truth: "Exact pixel masks & track trajectories",
    source: "CellVision deterministic generator",
    license: "MIT",
  },
];

describe("CellVision AI Scientific Workbench", () => {
  it("renders the 3-group 12-item IA, defaults to Light theme with toggle, supports Guided/Advanced modes, and previews datasets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/datasets/load")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSession) });
        }
        if (url.includes("/datasets/synthetic_benchmark/preview")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                dataset_id: "synthetic_benchmark",
                preview_image_b64: "data:image/png;base64,AA==",
                metadata: mockSession.metadata,
                catalog_info: mockCatalog[0],
              }),
          });
        }
        if (url.includes("/datasets")) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ datasets: mockCatalog }) });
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
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                total: 1,
                detections: [
                  {
                    frame: 0,
                    object_id: 1,
                    centroid_x: 32,
                    centroid_y: 44,
                    area_px: 120,
                    bbox_min_row: 35,
                    bbox_min_col: 22,
                    bbox_max_row: 53,
                    bbox_max_col: 42,
                    mean_intensity: 850,
                    max_intensity: 1400,
                    min_intensity: 150,
                    integrated_intensity: 102000,
                    perimeter_px: 38,
                    circularity: 0.94,
                    eccentricity: 0.25,
                    solidity: 0.98,
                    major_axis_length_px: 13,
                    minor_axis_length_px: 12,
                  },
                ],
              }),
          });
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
              applied_steps: ["tophat(r=25)"],
              scientific_notes: ["Raw photometry preserved."],
              segmentation_summary: { method: "watershed", num_objects: 1, threshold_value: 0.4, segmented_area_px: 120, segmented_area_pct: 0.73 },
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

    // Light theme default + toggle to Dark theme
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    const themeToggle = screen.getByRole("button", { name: /Toggle color theme/i });
    fireEvent.click(themeToggle);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    fireEvent.click(themeToggle);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    // 3 Groups & 12 Navigation Items
    expect(screen.getAllByText("A. Workspace").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("B. Analysis")).toBeInTheDocument();
    expect(screen.getByText("C. Research")).toBeInTheDocument();

    [
      "Overview",
      "Dataset Explorer",
      "Image Viewer",
      "Preprocessing",
      "Segmentation",
      "Object Detection",
      "Tracking",
      "Quantitative Analysis",
      "Validation",
      "Benchmark Comparison",
      "Export Results",
      "Methodology & Learning Resources",
    ].forEach((label) => {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    });

    // Guided -> Advanced toggle works cleanly
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(screen.getByText(/Advanced Research Mode/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guided" }));
    expect(screen.getByText(/Guided Learning Mode/i)).toBeInTheDocument();

    // Dataset Explorer -> Preview Frame 0
    fireEvent.click(screen.getByRole("button", { name: "Dataset Explorer" }));
    const previewBtn = await screen.findByRole("button", { name: /Preview Frame 0/i });
    fireEvent.click(previewBtn);
    await waitFor(() => {
      expect(screen.getByText(/Frame-0 Dataset Preview/i)).toBeInTheDocument();
    });

    // Object Detection row click highlights selected object
    fireEvent.click(screen.getByRole("button", { name: "Object Detection" }));
    const objRowCell = await screen.findByText("#1");
    fireEvent.click(objRowCell);
    await waitFor(() => {
      expect(screen.getByText(/Selected Object #1/i)).toBeInTheDocument();
    });
  });
});
