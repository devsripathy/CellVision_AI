import React, { useEffect, useState } from "react";
import { Loader2, Play, RotateCcw, Sliders } from "lucide-react";
import type {
  AnalysisSessionData,
  ExperimentMode,
  FrameVisuals,
  PreprocessingConfig,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { GuidedExplainer } from "../UI/GuidedExplainer";
import { TermTooltip } from "../UI/TermTooltip";

interface PreprocessingSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  mode: ExperimentMode;
  running: boolean;
  onApply: (nextPreproc: PreprocessingConfig) => Promise<void>;
}

export const PreprocessingSection: React.FC<PreprocessingSectionProps> = ({
  session,
  frameVisuals,
  mode,
  running,
  onApply,
}) => {
  const activeConfig = session.config.preprocessing;
  const [draft, setDraft] = useState<PreprocessingConfig>(activeConfig);
  const [syncZoom, setSyncZoom] = useState(1);
  const [syncPan, setSyncPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setDraft(session.config.preprocessing);
  }, [session.session_id, session.config.preprocessing]);

  if (!frameVisuals) {
    return <div className="text-sm" style={{ color: "var(--text-secondary)" }}>Loading frame visuals...</div>;
  }

  const { metadata } = session;

  const isBgChanged =
    draft.background_method !== activeConfig.background_method ||
    draft.background_radius !== activeConfig.background_radius ||
    draft.channel_index !== activeConfig.channel_index;
  const isNoiseChanged =
    draft.gaussian_sigma !== activeConfig.gaussian_sigma ||
    draft.median_radius !== activeConfig.median_radius ||
    draft.denoise_method !== activeConfig.denoise_method;
  const isNormChanged =
    draft.normalization !== activeConfig.normalization ||
    draft.apply_clahe !== activeConfig.apply_clahe ||
    draft.percentile_low !== activeConfig.percentile_low ||
    draft.percentile_high !== activeConfig.percentile_high ||
    draft.clahe_clip_limit !== activeConfig.clahe_clip_limit;
  const hasPendingChanges = isBgChanged || isNoiseChanged || isNormChanged;

  const pipelineSummary = [
    {
      step: "1. Channel & Raw Extraction",
      detail: `Ch ${draft.channel_index}${metadata.num_channels > 1 ? " (selected plane)" : " (single channel)"}`,
      changed: draft.channel_index !== activeConfig.channel_index,
    },
    {
      step: "2. Background Correction",
      detail:
        draft.background_method === "none"
          ? "Skipped (none)"
          : `${draft.background_method} · radius ${draft.background_radius} px`,
      changed:
        draft.background_method !== activeConfig.background_method ||
        draft.background_radius !== activeConfig.background_radius,
    },
    {
      step: "3. Noise Reduction",
      detail: `Gaussian σ=${draft.gaussian_sigma.toFixed(1)} · Median r=${draft.median_radius} · ${draft.denoise_method}`,
      changed: isNoiseChanged,
    },
    {
      step: "4. Normalization & Contrast",
      detail: `${draft.normalization}${draft.apply_clahe ? ` + CLAHE (clip=${draft.clahe_clip_limit.toFixed(2)})` : ""}`,
      changed: isNormChanged,
    },
  ];

  return (
    <div className="space-y-5">
      {mode === "guided" && (
        <GuidedExplainer
          title="Signal Preprocessing Playground"
          problemSolved="Raw fluorescence images often contain uneven illumination, out-of-focus haze, and Poisson/readout shot noise that cause simple thresholds to merge cells or trigger false detections."
          algorithmLogic="Background subtraction removes slow spatial gradients; Gaussian/median filtering suppresses high-frequency noise; normalization rescales dynamic range cleanly for thresholding — while object intensity descriptors are still extracted from the raw unmodified pixels."
          parameterEffects="Increase BG Radius above the largest cell diameter so cells aren't hollowed out. Increase Gaussian σ carefully: higher σ cuts noise but blurs close neighbors together."
          howToRead="Compare Raw vs Preprocessed SNR and Est. BG side-by-side at matched zoom. Notice how noise σ drops and foreground/background separation sharpens."
          limitations="Avoid enabling CLAHE for quantitative intensity interpretation; CLAHE boosts local visual contrast non-linearly and can amplify flat background noise."
        />
      )}

      {/* Controls Card */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <Sliders className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Preprocessing &amp; Noise Reduction Playground
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Adjust grouped parameters below and re-run the pipeline. Raw camera intensities are preserved for measurement.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasPendingChanges && (
              <button
                type="button"
                onClick={() => setDraft(activeConfig)}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-secondary)",
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Revert Draft
              </button>
            )}
            <button
              type="button"
              disabled={running}
              onClick={() => onApply(draft)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Apply &amp; Re-run Pipeline
            </button>
          </div>
        </div>

        {/* Pipeline Transformation Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {pipelineSummary.map((item) => (
            <div
              key={item.step}
              className="rounded-lg border px-3 py-2 text-xs transition"
              style={{
                backgroundColor: item.changed ? "var(--status-warning-bg)" : "var(--bg-surface-alt)",
                borderColor: item.changed ? "var(--status-warning-border)" : "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{item.step}</span>
                {item.changed && (
                  <span
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                    style={{ color: "var(--status-warning-text)" }}
                  >
                    modified
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
                {item.detail}
              </div>
            </div>
          ))}
        </div>

        {/* Logically Grouped Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          {/* Group 1: Background Correction */}
          <div className="sci-panel-muted p-3.5 space-y-3">
            <div className="font-semibold text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              1. Background Correction
            </div>
            {metadata.num_channels > 1 && (
              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Channel Index</label>
                <input
                  type="number"
                  min={0}
                  max={metadata.num_channels - 1}
                  value={draft.channel_index}
                  onChange={(e) => setDraft({ ...draft, channel_index: Number(e.target.value) })}
                  className="sci-input w-full px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
            )}
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Method</label>
              <select
                value={draft.background_method}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    background_method: e.target.value as PreprocessingConfig["background_method"],
                  })
                }
                className="sci-input w-full px-2.5 py-1.5 text-xs"
              >
                <option value="tophat">Morphological Top-Hat</option>
                <option value="gaussian">Gaussian Subtraction</option>
                <option value="rolling_ball">Rolling Ball</option>
                <option value="none">None</option>
              </select>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span style={{ color: "var(--text-secondary)" }}>Structuring Radius</span>
                <span className="font-mono">{draft.background_radius} px</span>
              </div>
              <input
                type="range"
                min={5}
                max={80}
                value={draft.background_radius}
                onChange={(e) => setDraft({ ...draft, background_radius: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
          </div>

          {/* Group 2: Noise Reduction */}
          <div className="sci-panel-muted p-3.5 space-y-3">
            <div className="font-semibold text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              2. Noise Reduction
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span style={{ color: "var(--text-secondary)" }}>Gaussian Blur σ</span>
                <span className="font-mono">{draft.gaussian_sigma.toFixed(1)} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.2}
                value={draft.gaussian_sigma}
                onChange={(e) => setDraft({ ...draft, gaussian_sigma: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span style={{ color: "var(--text-secondary)" }}>Median Filter Radius</span>
                <span className="font-mono">{draft.median_radius} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={1}
                value={draft.median_radius}
                onChange={(e) => setDraft({ ...draft, median_radius: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Edge-Preserving Denoiser</label>
              <select
                value={draft.denoise_method}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    denoise_method: e.target.value as PreprocessingConfig["denoise_method"],
                  })
                }
                className="sci-input w-full px-2.5 py-1.5 text-xs"
              >
                <option value="none">None</option>
                <option value="bilateral">Bilateral Filter</option>
                <option value="nlm">Non-Local Means</option>
              </select>
            </div>
          </div>

          {/* Group 3: Normalization & Contrast */}
          <div className="sci-panel-muted p-3.5 space-y-3">
            <div className="font-semibold text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              3. Normalization &amp; Contrast
            </div>
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Normalization Scheme</label>
              <select
                value={draft.normalization}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    normalization: e.target.value as PreprocessingConfig["normalization"],
                  })
                }
                className="sci-input w-full px-2.5 py-1.5 text-xs"
              >
                <option value="percentile">Percentile Clipping</option>
                <option value="minmax">Min–Max [0, 1]</option>
                <option value="zscore">Z-Score Standardization</option>
                <option value="none">None</option>
              </select>
            </div>

            {mode === "advanced" && draft.normalization === "percentile" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Low %</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={20}
                    value={draft.percentile_low}
                    onChange={(e) => setDraft({ ...draft, percentile_low: Number(e.target.value) })}
                    className="sci-input w-full px-2 py-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>High %</label>
                  <input
                    type="number"
                    step="0.1"
                    min={80}
                    max={100}
                    value={draft.percentile_high}
                    onChange={(e) => setDraft({ ...draft, percentile_high: Number(e.target.value) })}
                    className="sci-input w-full px-2 py-1 font-mono text-xs"
                  />
                </div>
              </div>
            )}

            <div className="pt-1 space-y-2">
              <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: "var(--text-primary)" }}>
                <input
                  type="checkbox"
                  checked={draft.apply_clahe}
                  onChange={(e) => setDraft({ ...draft, apply_clahe: e.target.checked })}
                  className="accent-[var(--accent-primary)]"
                />
                <span>
                  <TermTooltip
                    term="Apply CLAHE"
                    explanation="Contrast Limited Adaptive Histogram Equalization boosts local contrast for segmentation/visualization, but is non-linear for photometry."
                  />
                </span>
              </label>
              {mode === "advanced" && draft.apply_clahe && (
                <div>
                  <div className="flex justify-between mb-1">
                    <span style={{ color: "var(--text-secondary)" }}>CLAHE Clip Limit</span>
                    <span className="font-mono">{draft.clahe_clip_limit.toFixed(3)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.005}
                    max={0.1}
                    step={0.005}
                    value={draft.clahe_clip_limit}
                    onChange={(e) => setDraft({ ...draft, clahe_clip_limit: Number(e.target.value) })}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Comparison Canvases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`Original Raw Frame #${frameVisuals.frame}`}
          subtitle={`BG: ${frameVisuals.raw_metrics.estimated_bg_mean.toFixed(1)} · Noise σ: ${frameVisuals.raw_metrics.estimated_noise_sigma.toFixed(2)} · SNR: ${frameVisuals.raw_metrics.estimated_snr.toFixed(2)}`}
          src={frameVisuals.original_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Raw Reference"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
        <PanZoomImageViewer
          title={`Preprocessed Frame #${frameVisuals.frame}`}
          subtitle={`BG: ${frameVisuals.processed_metrics.estimated_bg_mean.toFixed(3)} · Noise σ: ${frameVisuals.processed_metrics.estimated_noise_sigma.toFixed(4)} · SNR: ${frameVisuals.processed_metrics.estimated_snr.toFixed(2)}`}
          src={frameVisuals.preprocessed_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Synchronized Pan/Zoom"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
      </div>

      {/* Execution Steps & Photometry Distinction */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="sci-panel p-4">
          <h4 className="font-semibold mb-2" style={{ color: "var(--text-primary)" }}>
            Executed Transformation Sequence
          </h4>
          <ol className="list-decimal list-inside space-y-1 font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {frameVisuals.applied_steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        </div>
        <div className="sci-panel p-4">
          <h4 className="font-semibold mb-2" style={{ color: "var(--text-primary)" }}>
            Photometry vs Display Integrity Notes
          </h4>
          <ul className="list-disc list-inside space-y-1" style={{ color: "var(--text-secondary)" }}>
            {frameVisuals.scientific_notes.map((n, idx) => (
              <li key={idx}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
