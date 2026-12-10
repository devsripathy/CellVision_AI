import React, { useState } from "react";
import { Layers, Loader2, Play } from "lucide-react";
import type { AnalysisSessionData, FrameVisuals, SegmentationConfig } from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";

interface SegmentationSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  running: boolean;
  onApply: (nextSeg: SegmentationConfig) => Promise<void>;
}

export const SegmentationSection: React.FC<SegmentationSectionProps> = ({
  session,
  frameVisuals,
  running,
  onApply,
}) => {
  const [draft, setDraft] = useState<SegmentationConfig>(session.config.segmentation);
  const [syncZoom, setSyncZoom] = useState(1);
  const [syncPan, setSyncPan] = useState({ x: 0, y: 0 });

  React.useEffect(() => {
    setDraft(session.config.segmentation);
  }, [session.session_id, session.config.segmentation]);

  if (!frameVisuals) {
    return <div className="text-sm text-slate-400">Loading frame visuals...</div>;
  }

  const { metadata } = session;
  const { segmentation_summary } = frameVisuals;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-400" />
              Segmentation Pipeline Controls
            </h3>
            <p className="text-xs text-slate-400">
              Frame #{frameVisuals.frame}: {segmentation_summary.num_objects} objects detected via{" "}
              <span className="font-mono text-cyan-300">{segmentation_summary.method}</span>
              {segmentation_summary.threshold_value !== null &&
                ` (threshold=${segmentation_summary.threshold_value.toFixed(4)})`}
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => onApply(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Segmentation
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Method</label>
            <select
              value={draft.method}
              onChange={(e) =>
                setDraft({ ...draft, method: e.target.value as SegmentationConfig["method"] })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            >
              <option value="watershed">Otsu + Watershed</option>
              <option value="otsu">Global Otsu</option>
              <option value="adaptive">Local Adaptive</option>
            </select>
          </div>

          {draft.method !== "adaptive" ? (
            <div>
              <label className="block text-slate-400 mb-1">
                Threshold Scale ({draft.threshold_scale.toFixed(2)}×)
              </label>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={draft.threshold_scale}
                onChange={(e) => setDraft({ ...draft, threshold_scale: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </div>
          ) : (
            <div>
              <label className="block text-slate-400 mb-1">
                Adaptive Block ({draft.adaptive_block_size} px)
              </label>
              <input
                type="range"
                min={11}
                max={91}
                step={2}
                value={draft.adaptive_block_size}
                onChange={(e) => setDraft({ ...draft, adaptive_block_size: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </div>
          )}

          <div>
            <label className="block text-slate-400 mb-1">Opening Radius ({draft.opening_radius})</label>
            <input
              type="range"
              min={0}
              max={6}
              value={draft.opening_radius}
              onChange={(e) => setDraft({ ...draft, opening_radius: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Closing Radius ({draft.closing_radius})</label>
            <input
              type="range"
              min={0}
              max={6}
              value={draft.closing_radius}
              onChange={(e) => setDraft({ ...draft, closing_radius: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Min Object Area (px²)</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={draft.min_object_area}
              onChange={(e) => setDraft({ ...draft, min_object_area: Number(e.target.value) })}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
            />
          </div>

          {draft.method === "watershed" && (
            <div>
              <label className="block text-slate-400 mb-1">
                Watershed Min Dist ({draft.watershed_min_distance} px)
              </label>
              <input
                type="range"
                min={3}
                max={30}
                value={draft.watershed_min_distance}
                onChange={(e) =>
                  setDraft({ ...draft, watershed_min_distance: Number(e.target.value) })
                }
                className="w-full accent-emerald-400"
              />
            </div>
          )}

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={draft.clear_border}
                onChange={(e) => setDraft({ ...draft, clear_border: e.target.checked })}
                className="accent-emerald-500"
              />
              Clear Border Objects
            </label>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`Instance Overlay (Frame #${frameVisuals.frame})`}
          subtitle={`${segmentation_summary.num_objects} segmented instances overlaid on raw signal`}
          src={frameVisuals.segmentation_overlay_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Labeled Instances"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
        <PanZoomImageViewer
          title={`Binary Foreground Mask (Frame #${frameVisuals.frame})`}
          subtitle="Post-morphology foreground mask prior to regionprops extraction"
          src={frameVisuals.segmentation_mask_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Binary Mask"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
        />
      </div>
    </div>
  );
};
