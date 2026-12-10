import React from "react";
import { BookOpen } from "lucide-react";
import type { AnalysisSessionData, FrameVisuals } from "../../types/cellvision";

interface LearningCentreSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
}

export const LearningCentreSection: React.FC<LearningCentreSectionProps> = ({
  session,
  frameVisuals,
}) => {
  const { metadata, config, analysis } = session;
  const { summary, units } = analysis;

  const topics = [
    {
      num: "01",
      title: "Fluorescence Microscopy Basics",
      body: "Fluorescent probes absorb excitation photons and emit longer-wavelength light captured as camera Analog-to-Digital Units (ADU). Contrast arises from sparse labeled structures against dim dark-current and autofluorescence background.",
      live: `Active Frame Mean Raw Signal: ${summary.mean_fluorescence_intensity.toFixed(1)} ADU · Est. SNR: ${frameVisuals ? frameVisuals.raw_metrics.estimated_snr.toFixed(2) : "—"}`,
    },
    {
      num: "02",
      title: "Why Raw Photometry Differs from Visual Contrast",
      body: "Applying display LUTs, percentile stretching, or CLAHE improves human visibility and boundary segmentation, but changes relative pixel values. Quantitative measurements (integrated/mean intensity) MUST sample the unmodified raw pixels inside segmented masks.",
      live: `Photometry Channel: Ch ${config.preprocessing.channel_index} (${metadata.dtype}) · Normalization for mask only: ${config.preprocessing.normalization}`,
    },
    {
      num: "03",
      title: "Foreground Segmentation & Thresholding",
      body: "Segmentation partitions each frame into foreground (candidate biological objects) and background pixels, followed by morphological cleanup (opening/closing/hole-filling) to turn pixel clouds into clean object masks.",
      live: `Active Method: ${config.segmentation.method} · Min Object Area: ${config.segmentation.min_object_area} px²`,
    },
    {
      num: "04",
      title: "Global Otsu Thresholding",
      body: "Finds a single global intensity cutoff t* that minimizes intra-class intensity variance across the whole frame histogram. Fast and parameter-free when field illumination is flat.",
      live: `Frame Threshold Value: ${frameVisuals?.segmentation_summary.threshold_value !== null && frameVisuals?.segmentation_summary.threshold_value !== undefined ? frameVisuals.segmentation_summary.threshold_value.toFixed(4) : "Adaptive/Local"}`,
    },
    {
      num: "05",
      title: "Local Adaptive Thresholding",
      body: "Computes a spatially varying threshold centered at each pixel over a local block window minus an offset constant. Rescues dim cells near uneven field edges, but can hollow out nuclei larger than the block window.",
      live: `Adaptive Window Block: ${config.segmentation.adaptive_block_size} px · Offset: ${config.segmentation.adaptive_offset}`,
    },
    {
      num: "06",
      title: "Intensity-Guided Watershed Splitting",
      body: "Computes Euclidean distance from mask edges to locate distinct nuclear peaks separated by at least watershed_min_distance, then floods basins to split touching clusters cleanly along saddle valleys.",
      live: `Peak Min Distance: ${config.segmentation.watershed_min_distance} px · Frame Objects: ${frameVisuals?.segmentation_summary.num_objects ?? "—"}`,
    },
    {
      num: "07",
      title: "Object Detection vs. Multi-Frame Tracking",
      body: "Detection measures static geometry (centroid, area, circularity, bounding box) inside each frame independently. Tracking solves correspondence across consecutive frames to assign persistent IDs over time.",
      live: `Total Frame Detections: ${summary.total_detections} · Persistent Tracks: ${summary.total_tracks}`,
    },
    {
      num: "08",
      title: "Multi-Object Tracking, Search Range & Memory Gaps",
      body: "Trackpy (Crocker–Grier) and Hungarian nearest-neighbor solvers link detections within search_range_px while optionally bridging brief missing frames up to memory_frames. Gap bridging never infers cell division lineage.",
      live: `Engine: ${config.tracking.method} · Search: ${config.tracking.search_range_px} px · Memory: ${config.tracking.memory_frames}f (${summary.gap_events_bridged} bridged)`,
    },
    {
      num: "09",
      title: "Dice & IoU (Jaccard) Overlap Metrics",
      body: "For binary masks GT and Pred: IoU = TP / (TP + FP + FN) and Dice = 2TP / (2TP + FP + FN). Official CTC SEG additionally weights object-level correspondence and requires >50% overlap per GT instance.",
      live: "Verify exact pixel TP, FP, and FN masks interactively in Section C.1 (Validation).",
    },
    {
      num: "10",
      title: "Mean Squared Displacement (MSD)",
      body: "MSD(Δt) = ⟨|r(t + Δt) − r(t)|²⟩ quantifies transport physics over lag time Δt: linear slope implies free diffusion (MSD ∝ Δt), concave-up indicates directed flow, and plateauing indicates confinement.",
      live: `MSD Points Computed: ${analysis.msd_curve.length} lag steps (${units.temporal}) on observed points only`,
    },
    {
      num: "11",
      title: "Spatial & Temporal Image Calibration",
      body: "Microscope pixels and camera frames convert to physical biology (µm/s, µm²) only when objective pixel size (µm/px) and acquisition interval (s/frame) are known. Missing headers keep values honestly in native pixels and frames.",
      live: `Active Calibration: ${metadata.pixel_size_um ? `${metadata.pixel_size_um} µm/px` : "pixels"} · ${metadata.frame_interval_s ? `${metadata.frame_interval_s} s/frame` : "frames"}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="sci-panel p-5 space-y-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
          <h3 className="font-serif-research text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
            Methodology &amp; Computational Microscopy Reference
          </h3>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Concise reference notes linked directly to live metrics from your current session (
          <span className="font-medium">{metadata.source_name}</span>).
        </p>
      </div>

      {/* Visual Schematics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Schematic 1: Thresholding & Watershed */}
        <div className="sci-panel p-4 space-y-2">
          <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Schematic A · Distance Watershed Splitting
          </div>
          <svg viewBox="0 0 260 95" className="w-full h-24 rounded border" style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}>
            <ellipse cx="95" cy="48" rx="44" ry="30" fill="rgba(15,118,110,0.22)" stroke="#0f766e" strokeWidth="1.5" />
            <ellipse cx="165" cy="48" rx="44" ry="30" fill="rgba(15,118,110,0.22)" stroke="#0f766e" strokeWidth="1.5" />
            <line x1="130" y1="12" x2="130" y2="84" stroke="#dc2626" strokeWidth="1.8" strokeDasharray="4 2" />
            <circle cx="95" cy="48" r="3.5" fill="#0f766e" />
            <circle cx="165" cy="48" r="3.5" fill="#0f766e" />
            <text x="58" y="88" fontSize="9" fill="currentColor">Peak 1</text>
            <text x="150" y="88" fontSize="9" fill="currentColor">Peak 2</text>
            <text x="103" y="12" fontSize="8" fill="#dc2626">Watershed Ridge</text>
          </svg>
        </div>

        {/* Schematic 2: TP / FP / FN */}
        <div className="sci-panel p-4 space-y-2">
          <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Schematic B · Dice &amp; IoU Overlap Regions
          </div>
          <svg viewBox="0 0 260 95" className="w-full h-24 rounded border" style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}>
            <circle cx="105" cy="48" r="28" fill="rgba(6,182,212,0.28)" stroke="#0284c7" strokeWidth="1.5" />
            <circle cx="150" cy="48" r="28" fill="rgba(220,38,38,0.24)" stroke="#dc2626" strokeWidth="1.5" />
            <path d="M 127.5 29 A 28 28 0 0 1 127.5 67 A 28 28 0 0 1 127.5 29 Z" fill="rgba(16,185,129,0.55)" />
            <text x="64" y="50" fontSize="9" fill="#0284c7">FN (GT)</text>
            <text x="121" y="50" fontSize="9" fontWeight="bold" fill="#065f46">TP</text>
            <text x="163" y="50" fontSize="9" fill="#b91c1c">FP</text>
          </svg>
        </div>

        {/* Schematic 3: MSD Regimes */}
        <div className="sci-panel p-4 space-y-2">
          <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Schematic C · MSD(Δt) Transport Regimes
          </div>
          <svg viewBox="0 0 260 95" className="w-full h-24 rounded border" style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}>
            <line x1="28" y1="80" x2="240" y2="80" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" />
            <line x1="28" y1="12" x2="28" y2="80" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" />
            <path d="M 28 80 Q 120 72 225 18" fill="none" stroke="#d97706" strokeWidth="2" />
            <line x1="28" y1="80" x2="225" y2="38" stroke="#0f766e" strokeWidth="1.8" />
            <path d="M 28 80 Q 100 50 225 56" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeDasharray="3 2" />
            <text x="148" y="20" fontSize="8" fill="#d97706">Directed</text>
            <text x="172" y="38" fontSize="8" fill="#0f766e">Diffusive</text>
            <text x="172" y="68" fontSize="8" fill="#2563eb">Confined</text>
          </svg>
        </div>
      </div>

      {/* 11 Concept Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {topics.map((t) => (
          <div key={t.num} className="sci-panel p-4 space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xs font-semibold" style={{ color: "var(--accent-primary)" }}>
                {t.num}
              </span>
              <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                {t.title}
              </h4>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {t.body}
            </p>
            <div
              className="rounded border px-2.5 py-1.5 font-mono text-[11px]"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent-text)",
              }}
            >
              {t.live}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
