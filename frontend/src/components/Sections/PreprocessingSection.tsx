import React, { useState } from "react";
import { Loader2, Play, Sliders } from "lucide-react";
import type { AnalysisSessionData, FrameVisuals, PreprocessingConfig } from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";

interface PreprocessingSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  running: boolean;
  onApply: (nextPreproc: PreprocessingConfig) => Promise<void>;
}

export const PreprocessingSection: React.FC<PreprocessingSectionProps> = ({
  session,
  frameVisuals,
  running,
  onApply,
}) => {
  const [draft, setDraft] = useState<PreprocessingConfig>(session.config.preprocessing);
  // Synchronized zoom & pan across side-by-side Original vs Processed frames
  const [syncZoom, setSyncZoom] = useState(1);
  const [syncPan, setSyncPan] = useState({ x: 0, y: 0 });

  React.useEffect(() => {
    setDraft(session.config.preprocessing);
  }, [session.session_id, session.config.preprocessing]);

  if (!frameVisuals) {
    return <div className="text-sm text-slate-400">Loading frame visuals...</div>;
  }

  const { metadata } = session;

  return (
    <div className="space-y-5">
      {/* Parameter Controls */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-cyan-400" />
              Preprocessing &amp; Noise Reduction Controls
            </h3>
            <p className="text-xs text-slate-400">
              Adjust background correction, spatial smoothing, and normalization; view synchronized comparison below.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => onApply(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Apply &amp; Re-run Pipeline
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          {metadata.num_channels > 1 && (
            <div>
              <label className="block text-slate-400 mb-1">Channel Index</label>
              <input
                type="number"
                min={0}
                max={metadata.num_channels - 1}
                value={draft.channel_index}
                onChange={(e) => setDraft({ ...draft, channel_index: Number(e.target.value) })}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="block text-slate-400 mb-1">Background Method</label>
            <select
              value={draft.background_method}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  background_method: e.target.value as PreprocessingConfig["background_method"],
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            >
              <option value="tophat">Morphological Top-Hat</option>
              <option value="gaussian">Gaussian Subtraction</option>
              <option value="rolling_ball">Rolling Ball</option>
              <option value="none">None</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">BG Radius ({draft.background_radius} px)</label>
            <input
              type="range"
              min={5}
              max={80}
              value={draft.background_radius}
              onChange={(e) => setDraft({ ...draft, background_radius: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Gaussian σ ({draft.gaussian_sigma.toFixed(1)})</label>
            <input
              type="range"
              min={0}
              max={5}
              step={0.2}
              value={draft.gaussian_sigma}
              onChange={(e) => setDraft({ ...draft, gaussian_sigma: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Median Radius ({draft.median_radius} px)</label>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={draft.median_radius}
              onChange={(e) => setDraft({ ...draft, median_radius: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Normalization</label>
            <select
              value={draft.normalization}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  normalization: e.target.value as PreprocessingConfig["normalization"],
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            >
              <option value="percentile">Percentile [0.5–99.8%]</option>
              <option value="minmax">Min–Max [0, 1]</option>
              <option value="zscore">Z-Score</option>
              <option value="none">None</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Denoise Filter</label>
            <select
              value={draft.denoise_method}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  denoise_method: e.target.value as PreprocessingConfig["denoise_method"],
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            >
              <option value="none">None</option>
              <option value="bilateral">Bilateral Filter</option>
              <option value="nlm">Non-Local Means</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={draft.apply_clahe}
                onChange={(e) => setDraft({ ...draft, apply_clahe: e.target.checked })}
                className="accent-cyan-500"
              />
              Enable CLAHE
            </label>
          </div>
        </div>
      </div>

      {/* Synchronized Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`Original Frame #${frameVisuals.frame}`}
          subtitle={`Est. BG: ${frameVisuals.raw_metrics.estimated_bg_mean.toFixed(1)} · Noise σ: ${frameVisuals.raw_metrics.estimated_noise_sigma.toFixed(2)} · SNR: ${frameVisuals.raw_metrics.estimated_snr.toFixed(2)}`}
          src={frameVisuals.original_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Raw Input"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
        <PanZoomImageViewer
          title={`Preprocessed Frame #${frameVisuals.frame}`}
          subtitle={`Est. BG: ${frameVisuals.processed_metrics.estimated_bg_mean.toFixed(3)} · Noise σ: ${frameVisuals.processed_metrics.estimated_noise_sigma.toFixed(4)} · SNR: ${frameVisuals.processed_metrics.estimated_snr.toFixed(2)}`}
          src={frameVisuals.preprocessed_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Synchronized View"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
      </div>

      {/* Provenance & Scientific Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <h4 className="font-semibold text-slate-100 mb-2">Applied Transformation Pipeline</h4>
          <ol className="list-decimal list-inside space-y-1 text-slate-300">
            {frameVisuals.applied_steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <h4 className="font-semibold text-slate-100 mb-2">Scientific Photometry Notes</h4>
          <ul className="list-disc list-inside space-y-1 text-amber-200/90">
            {frameVisuals.scientific_notes.map((n, idx) => (
              <li key={idx}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
