import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalysisSessionData, FrameVisuals } from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";

interface OriginalViewerSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  colormap: "gray" | "green" | "viridis";
  onColormapChange: (c: "gray" | "green" | "viridis") => void;
}

export const OriginalViewerSection: React.FC<OriginalViewerSectionProps> = ({
  session,
  frameVisuals,
  colormap,
  onColormapChange,
}) => {
  if (!frameVisuals) {
    return <div className="text-sm text-slate-400">Loading frame visuals...</div>;
  }

  const { metadata } = session;
  const { raw_metrics, intensity_histogram } = frameVisuals;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Original Raw Microscopy Frame</h3>
          <p className="text-xs text-slate-400">
            Display LUT only affects rendering; underlying pixel statistics remain unmodified.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Pseudocolor LUT:</span>
          {(["gray", "green", "viridis"] as const).map((lut) => (
            <button
              key={lut}
              type="button"
              onClick={() => onColormapChange(lut)}
              className={`rounded-md px-2.5 py-1 capitalize border transition ${
                colormap === lut
                  ? "bg-cyan-600 border-cyan-500 text-white"
                  : "bg-slate-950 border-slate-700 text-slate-300 hover:text-white"
              }`}
            >
              {lut}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <PanZoomImageViewer
            title={`Raw Frame #${frameVisuals.frame}`}
            subtitle={`${metadata.width} × ${metadata.height} px · dtype=${metadata.dtype} · channel=${session.config.preprocessing.channel_index}`}
            src={frameVisuals.original_image_b64}
            width={metadata.width}
            height={metadata.height}
            badge="Unmodified Signal"
          />
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Frame Intensity &amp; Noise Metrics
            </h4>
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-slate-400">Min / Max</dt>
              <dd className="font-mono text-slate-100">
                {raw_metrics.min.toFixed(1)} / {raw_metrics.max.toFixed(1)}
              </dd>
              <dt className="text-slate-400">Mean ± Std</dt>
              <dd className="font-mono text-slate-100">
                {raw_metrics.mean.toFixed(1)} ± {raw_metrics.std.toFixed(1)}
              </dd>
              <dt className="text-slate-400">Est. Background</dt>
              <dd className="font-mono text-cyan-300">{raw_metrics.estimated_bg_mean.toFixed(2)}</dd>
              <dt className="text-slate-400">Est. Noise σ (MAD)</dt>
              <dd className="font-mono text-amber-300">{raw_metrics.estimated_noise_sigma.toFixed(2)}</dd>
              <dt className="text-slate-400">Est. Signal / Noise</dt>
              <dd className="font-mono text-emerald-300">{raw_metrics.estimated_snr.toFixed(2)}</dd>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Raw Intensity Histogram
            </h4>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={intensity_histogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="bin" hide />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 11 }}
                  />
                  <Bar dataKey="count" name="Pixels" fill="#22d3ee" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
