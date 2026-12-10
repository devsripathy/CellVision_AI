import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalysisSessionData, ExperimentMode, FrameVisuals } from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { GuidedExplainer } from "../UI/GuidedExplainer";
import { TermTooltip } from "../UI/TermTooltip";

interface OriginalViewerSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  mode: ExperimentMode;
  colormap: "gray" | "green" | "viridis";
  onColormapChange: (c: "gray" | "green" | "viridis") => void;
  onChannelChange?: (channelIndex: number) => void;
}

export const OriginalViewerSection: React.FC<OriginalViewerSectionProps> = ({
  session,
  frameVisuals,
  mode,
  colormap,
  onColormapChange,
  onChannelChange,
}) => {
  if (!frameVisuals) {
    return <div className="text-sm" style={{ color: "var(--text-secondary)" }}>Loading frame visuals...</div>;
  }

  const { metadata, config } = session;
  const { raw_metrics, intensity_histogram } = frameVisuals;

  return (
    <div className="space-y-5">
      {mode === "guided" && (
        <GuidedExplainer
          title="Raw Fluorescence Inspection & LUTs"
          problemSolved="Allows researchers to inspect raw camera counts, background levels, noise floor, and saturation before applying any destructive filtering."
          algorithmLogic="Pseudocolor Lookup Tables (Grayscale, GFP-Green, Viridis) only change how intensity numbers map to screen colors during display; quantitative computations always read the underlying single-channel raw array."
          parameterEffects="Multi-channel stacks let you select which fluorescence channel feeds downstream segmentation. Scroll to zoom and drag to inspect diffraction-limited structures or hot pixels."
          howToRead="Check the histogram for clipping at max intensity (saturation) and verify estimated SNR exceeds ~3–5 before expecting reliable automatic thresholding."
        />
      )}

      {/* Top Display Bar */}
      <div className="sci-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Original Microscopy Image Viewer
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Pseudocolor LUT affects visualization only; raw photometry remains unmodified.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          {metadata.num_channels > 1 && onChannelChange && (
            <div className="flex items-center gap-2">
              <span style={{ color: "var(--text-secondary)" }}>Channel:</span>
              <select
                value={config.preprocessing.channel_index}
                onChange={(e) => onChannelChange(Number(e.target.value))}
                className="sci-input px-2 py-1 font-mono text-xs"
              >
                {Array.from({ length: metadata.num_channels }, (_, idx) => (
                  <option key={idx} value={idx}>
                    Ch {idx}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span style={{ color: "var(--text-secondary)" }}>LUT:</span>
            {(["gray", "green", "viridis"] as const).map((lut) => {
              const active = colormap === lut;
              return (
                <button
                  key={lut}
                  type="button"
                  onClick={() => onColormapChange(lut)}
                  className="rounded-md px-2.5 py-1 capitalize border transition font-medium"
                  style={{
                    backgroundColor: active ? "var(--accent-primary)" : "var(--bg-surface-alt)",
                    borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                  }}
                >
                  {lut}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Large Canvas + Diagnostic Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <PanZoomImageViewer
            title={`Raw Frame #${frameVisuals.frame}`}
            subtitle={`${metadata.width} × ${metadata.height} px · dtype=${metadata.dtype} · Ch=${config.preprocessing.channel_index}`}
            src={frameVisuals.original_image_b64}
            width={metadata.width}
            height={metadata.height}
            badge="Raw Photometry"
            canvasHeightClass="h-96 md:h-[480px]"
          />
        </div>

        <div className="space-y-4">
          <div className="sci-panel p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              Frame Signal &amp; Noise Diagnostics
            </h4>
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt style={{ color: "var(--text-secondary)" }}>Intensity [Min / Max]</dt>
              <dd className="font-mono font-medium">
                {raw_metrics.min.toFixed(1)} / {raw_metrics.max.toFixed(1)}
              </dd>
              <dt style={{ color: "var(--text-secondary)" }}>Mean ± Std</dt>
              <dd className="font-mono font-medium">
                {raw_metrics.mean.toFixed(1)} ± {raw_metrics.std.toFixed(1)}
              </dd>
              <dt style={{ color: "var(--text-secondary)" }}>Est. Background</dt>
              <dd className="font-mono" style={{ color: "var(--accent-text)" }}>
                {raw_metrics.estimated_bg_mean.toFixed(2)}
              </dd>
              <dt style={{ color: "var(--text-secondary)" }}>
                <TermTooltip
                  term="Est. Noise σ (MAD)"
                  explanation="Robust background noise standard deviation estimated via Median Absolute Deviation of high-frequency image residuals."
                />
              </dt>
              <dd className="font-mono">{raw_metrics.estimated_noise_sigma.toFixed(2)}</dd>
              <dt style={{ color: "var(--text-secondary)" }}>
                <TermTooltip
                  term="Est. Signal / Noise"
                  explanation="Peak/foreground excess above background divided by estimated noise σ."
                />
              </dt>
              <dd className="font-mono font-semibold" style={{ color: "var(--status-success-text)" }}>
                {raw_metrics.estimated_snr.toFixed(2)}
              </dd>
            </dl>
          </div>

          <div className="sci-panel p-4 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              Raw Intensity Histogram
            </h4>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Pixel count vs raw camera intensity bins (ADU)
            </p>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={intensity_histogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="bin" hide />
                  <YAxis stroke="var(--chart-axis)" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--chart-tooltip-bg)",
                      borderColor: "var(--chart-tooltip-border)",
                      fontSize: 11,
                      color: "var(--text-primary)",
                    }}
                  />
                  <Bar dataKey="count" name="Pixels" fill="var(--accent-primary)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="sci-panel-muted p-3.5 text-xs space-y-1">
            <div className="font-semibold" style={{ color: "var(--text-primary)" }}>Calibration Metadata</div>
            <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Spatial: {metadata.pixel_size_um ? `${metadata.pixel_size_um} µm/px` : "Not supplied (pixels)"}
            </div>
            <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Temporal: {metadata.frame_interval_s ? `${metadata.frame_interval_s} s/frame` : "Not supplied (frames)"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
