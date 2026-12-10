import React, { useEffect, useState } from "react";
import { AlertCircle, Layers, Loader2, Play } from "lucide-react";
import type {
  AnalysisSessionData,
  ExperimentMode,
  FrameVisuals,
  SegmentationConfig,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface SegmentationSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  mode: ExperimentMode;
  running: boolean;
  onApply: (nextSeg: SegmentationConfig) => Promise<void>;
}

const METHOD_META: Record<
  SegmentationConfig["method"],
  {
    label: string;
    summary: string;
    failureModes: string;
  }
> = {
  otsu: {
    label: "Global Otsu Thresholding",
    summary:
      "Finds the single intensity threshold minimizing intra-class variance across the foreground and background histogram.",
    failureModes:
      "Fails under uneven field illumination, merges touching cells into one binary component, and drops dim cells when bright debris skews the global histogram.",
  },
  adaptive: {
    label: "Local Adaptive Thresholding",
    summary:
      "Computes a spatially varying threshold over local pixel neighborhoods (Gaussian-weighted window minus offset).",
    failureModes:
      "Can produce hollow centers inside large uniform nuclei if block size is smaller than the object diameter, or speckle fragments in flat background regions.",
  },
  watershed: {
    label: "Intensity-Guided Watershed",
    summary:
      "Combines global thresholding + Euclidean distance transform peaks to split touching or clustered nuclei cleanly along intensity valleys.",
    failureModes:
      "Over-segments elongated or irregular cells into pieces if watershed_min_distance is too small relative to nuclear diameter.",
  },
};

export const SegmentationSection: React.FC<SegmentationSectionProps> = ({
  session,
  frameVisuals,
  mode,
  running,
  onApply,
}) => {
  const [perMethodConfigs, setPerMethodConfigs] = useState<
    Record<SegmentationConfig["method"], SegmentationConfig>
  >(() => ({
    otsu: { ...session.config.segmentation, method: "otsu" },
    adaptive: { ...session.config.segmentation, method: "adaptive" },
    watershed: { ...session.config.segmentation, method: "watershed" },
  }));

  const [activeMethod, setActiveMethod] = useState<SegmentationConfig["method"]>(
    session.config.segmentation.method
  );
  const [syncZoom, setSyncZoom] = useState(1);
  const [syncPan, setSyncPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const incoming = session.config.segmentation;
    setActiveMethod(incoming.method);
    setPerMethodConfigs((prev) => ({
      ...prev,
      [incoming.method]: { ...incoming },
    }));
  }, [session.session_id, session.config.segmentation]);

  const draft = perMethodConfigs[activeMethod];
  const updateDraft = (patch: Partial<SegmentationConfig>) => {
    setPerMethodConfigs((prev) => ({
      ...prev,
      [activeMethod]: { ...prev[activeMethod], ...patch, method: activeMethod },
    }));
  };

  if (!frameVisuals) {
    return <div className="text-sm" style={{ color: "var(--text-secondary)" }}>Loading frame visuals...</div>;
  }

  const { metadata, stage_timings_ms } = session;
  const { segmentation_summary } = frameVisuals;
  const methodInfo = METHOD_META[activeMethod];
  const areaPx = segmentation_summary.segmented_area_px ?? 0;
  const areaPct =
    segmentation_summary.segmented_area_pct ??
    (metadata.width * metadata.height > 0 ? (100 * areaPx) / (metadata.width * metadata.height) : 0);

  return (
    <div className="space-y-5">
      {mode === "guided" && (
        <GuidedExplainer
          title={`Segmentation Playground · ${methodInfo.label}`}
          problemSolved="Separates true fluorescent foreground objects (cells/nuclei) from background pixels and splits touching neighbors into discrete measurable instances."
          algorithmLogic={methodInfo.summary}
          parameterEffects="Switching between Otsu, Adaptive, and Watershed preserves each method's own tuned parameters automatically. Use Min Object Area to reject noise specks and Watershed Min Dist to prevent over-splitting nuclei."
          howToRead="Inspect all 4 synchronized panels below together: Original -> Preprocessed -> Binary Mask -> Overlay. Zoom into dense clusters to inspect boundary precision."
          limitations={methodInfo.failureModes}
        />
      )}

      {/* Controls & Method Selector */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <Layers className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Segmentation Method &amp; Parameter Playground
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Parameters are remembered independently per method when comparing Global Otsu, Local Adaptive, and Watershed.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => onApply(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Segmentation
          </button>
        </div>

        {/* Method Tabs */}
        <div className="flex flex-wrap gap-2">
          {(["watershed", "otsu", "adaptive"] as const).map((m) => {
            const selected = activeMethod === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setActiveMethod(m)}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium transition"
                style={{
                  backgroundColor: selected ? "var(--accent-soft)" : "var(--bg-surface-alt)",
                  borderColor: selected ? "var(--accent-primary)" : "var(--border-subtle)",
                  color: selected ? "var(--accent-text)" : "var(--text-secondary)",
                }}
              >
                {METHOD_META[m].label}
              </button>
            );
          })}
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          {activeMethod !== "adaptive" ? (
            <div>
              <div className="flex justify-between mb-1">
                <span style={{ color: "var(--text-secondary)" }}>Threshold Scale</span>
                <span className="font-mono">{draft.threshold_scale.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={draft.threshold_scale}
                onChange={(e) => updateDraft({ threshold_scale: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
          ) : (
            <>
              <div>
                <div className="flex justify-between mb-1">
                  <span style={{ color: "var(--text-secondary)" }}>Adaptive Block</span>
                  <span className="font-mono">{draft.adaptive_block_size} px</span>
                </div>
                <input
                  type="range"
                  min={11}
                  max={91}
                  step={2}
                  value={draft.adaptive_block_size}
                  onChange={(e) => updateDraft({ adaptive_block_size: Number(e.target.value) })}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>
              {mode === "advanced" && (
                <div>
                  <div className="flex justify-between mb-1">
                    <span style={{ color: "var(--text-secondary)" }}>Adaptive Offset</span>
                    <span className="font-mono">{draft.adaptive_offset.toFixed(3)}</span>
                  </div>
                  <input
                    type="range"
                    min={-0.1}
                    max={0.1}
                    step={0.005}
                    value={draft.adaptive_offset}
                    onChange={(e) => updateDraft({ adaptive_offset: Number(e.target.value) })}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <div className="flex justify-between mb-1">
              <span style={{ color: "var(--text-secondary)" }}>Opening Radius</span>
              <span className="font-mono">{draft.opening_radius} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              value={draft.opening_radius}
              onChange={(e) => updateDraft({ opening_radius: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span style={{ color: "var(--text-secondary)" }}>Closing Radius</span>
              <span className="font-mono">{draft.closing_radius} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              value={draft.closing_radius}
              onChange={(e) => updateDraft({ closing_radius: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>
              Min Area (px²)
            </label>
            <input
              type="number"
              min={1}
              max={5000}
              value={draft.min_object_area}
              onChange={(e) => updateDraft({ min_object_area: Number(e.target.value) })}
              className="sci-input w-full px-2.5 py-1 font-mono text-xs"
            />
          </div>

          {activeMethod === "watershed" && (
            <div>
              <div className="flex justify-between mb-1">
                <span style={{ color: "var(--text-secondary)" }}>Watershed Dist</span>
                <span className="font-mono">{draft.watershed_min_distance} px</span>
              </div>
              <input
                type="range"
                min={3}
                max={30}
                value={draft.watershed_min_distance}
                onChange={(e) => updateDraft({ watershed_min_distance: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
          )}

          {mode === "advanced" && (
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>
                Max Hole Fill (px²)
              </label>
              <input
                type="number"
                min={0}
                max={5000}
                value={draft.max_hole_area}
                onChange={(e) => updateDraft({ max_hole_area: Number(e.target.value) })}
                className="sci-input w-full px-2.5 py-1 font-mono text-xs"
              />
            </div>
          )}

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: "var(--text-primary)" }}>
              <input
                type="checkbox"
                checked={draft.clear_border}
                onChange={(e) => updateDraft({ clear_border: e.target.checked })}
                className="accent-[var(--accent-primary)]"
              />
              Clear Border Objects
            </label>
          </div>
        </div>

        {/* Summary Metrics & Legend */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t text-xs" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="sci-panel-muted px-3 py-2">
            <div style={{ color: "var(--text-muted)" }}>Active Algorithm</div>
            <div className="font-mono font-semibold mt-0.5">{segmentation_summary.method}</div>
          </div>
          <div className="sci-panel-muted px-3 py-2">
            <div style={{ color: "var(--text-muted)" }}>Frame Objects</div>
            <div className="font-mono font-semibold mt-0.5">{segmentation_summary.num_objects} instances</div>
          </div>
          <div className="sci-panel-muted px-3 py-2">
            <div style={{ color: "var(--text-muted)" }}>Segmented Area</div>
            <div className="font-mono font-semibold mt-0.5">
              {areaPx.toLocaleString()} px² ({areaPct.toFixed(2)}%)
            </div>
          </div>
          <div className="sci-panel-muted px-3 py-2">
            <div style={{ color: "var(--text-muted)" }}>Threshold / Seg Time</div>
            <div className="font-mono font-semibold mt-0.5">
              {segmentation_summary.threshold_value !== null ? segmentation_summary.threshold_value.toFixed(4) : "Local"} ·{" "}
              {stage_timings_ms ? `${stage_timings_ms.segmentation_ms.toFixed(0)} ms` : `${session.runtime_ms.toFixed(0)} ms`}
            </div>
          </div>
        </div>
      </div>

      {/* Color Legend + Synchronized 4-Panel Inspection */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
        <div className="flex flex-wrap items-center gap-4" style={{ color: "var(--text-secondary)" }}>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>Overlay Legend:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm bg-white border border-slate-400" /> Binary Foreground Mask (White)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm bg-emerald-400" /> Distinct Instance Contours &amp; Labels
          </span>
        </div>
        <span className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
          All 4 canvases zoom and pan together
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`1. Original Frame #${frameVisuals.frame}`}
          subtitle="Raw un-stretched signal prior to preprocessing"
          src={frameVisuals.original_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Original"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
          canvasHeightClass="h-72 md:h-80"
        />
        <PanZoomImageViewer
          title={`2. Preprocessed Signal #${frameVisuals.frame}`}
          subtitle={`${session.config.preprocessing.background_method} · σ=${session.config.preprocessing.gaussian_sigma}`}
          src={frameVisuals.preprocessed_image_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Preprocessed"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
          canvasHeightClass="h-72 md:h-80"
        />
        <PanZoomImageViewer
          title={`3. Binary Foreground Mask #${frameVisuals.frame}`}
          subtitle={`${areaPx.toLocaleString()} foreground pixels (${areaPct.toFixed(2)}% coverage)`}
          src={frameVisuals.segmentation_mask_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Binary Mask"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
          canvasHeightClass="h-72 md:h-80"
        />
        <PanZoomImageViewer
          title={`4. Segmentation Overlay #${frameVisuals.frame}`}
          subtitle={`${segmentation_summary.num_objects} labeled instances via ${segmentation_summary.method}`}
          src={frameVisuals.segmentation_overlay_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Overlay"
          zoom={syncZoom}
          onZoomChange={setSyncZoom}
          pan={syncPan}
          onPanChange={setSyncPan}
          canvasHeightClass="h-72 md:h-80"
        />
      </div>

      {/* Known Failure Cases Note */}
      <div
        className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--accent-primary)" }} />
        <div>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>Known Method Failure Cases ({methodInfo.label}): </span>
          {methodInfo.failureModes}
        </div>
      </div>
    </div>
  );
};
