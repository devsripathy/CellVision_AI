import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileCheck2, Loader2, Play, ShieldCheck } from "lucide-react";
import {
  fetchCTCAvailable,
  getCTCVerificationExportUrl,
  runCTCOfficialEval,
  verifyCTCFrame,
} from "../../services/api";
import type {
  CTCAvailableResponse,
  CTCFrameVerificationResult,
  CTCOfficialEvaluationResult,
  ExperimentMode,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface ValidationSectionProps {
  mode: ExperimentMode;
}

export const ValidationSection: React.FC<ValidationSectionProps> = ({ mode }) => {
  const [ctcCatalog, setCtcCatalog] = useState<CTCAvailableResponse | null>(null);
  const [ctcDataset, setCtcDataset] = useState("Fluo-N2DH-SIM+");
  const [ctcSequence, setCtcSequence] = useState("01");
  const [ctcTier, setCtcTier] = useState<"GT" | "ST">("GT");
  const [ctcFrame, setCtcFrame] = useState(0);
  const [ctcMethod, setCtcMethod] = useState<"otsu" | "adaptive" | "watershed">("otsu");
  const [ctcFrameLoading, setCtcFrameLoading] = useState(false);
  const [ctcFrameResult, setCtcFrameResult] = useState<CTCFrameVerificationResult | null>(null);
  const [ctcOfficialLoading, setCtcOfficialLoading] = useState(false);
  const [ctcOfficialResult, setCtcOfficialResult] = useState<CTCOfficialEvaluationResult | null>(null);
  const [ctcError, setCtcError] = useState<string | null>(null);
  const [syncZoom, setSyncZoom] = useState(1);
  const [syncPan, setSyncPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    fetchCTCAvailable()
      .then((res) => {
        setCtcCatalog(res);
        if (res.datasets.length > 0) {
          const first = res.datasets[0];
          setCtcDataset(first.dataset_name);
          setCtcSequence(first.sequence);
          if (first.gt_seg_frames.length > 0) {
            setCtcTier("GT");
            setCtcFrame(first.gt_seg_frames[0]);
          } else if (first.st_seg_frames.length > 0) {
            setCtcTier("ST");
            setCtcFrame(first.st_seg_frames[0]);
          }
        }
      })
      .catch(() => {
        // Ignore when offline or without local CTC folder
      });
  }, []);

  const activeTarget = ctcCatalog?.datasets.find(
    (d) => d.dataset_name === ctcDataset && d.sequence === ctcSequence
  );
  const availableFramesForTier =
    ctcTier === "GT" ? activeTarget?.gt_seg_frames ?? [] : activeTarget?.st_seg_frames ?? [];

  const handleRunCtcFrameAudit = async () => {
    try {
      setCtcError(null);
      setCtcFrameLoading(true);
      const res = await verifyCTCFrame({
        dataset_name: ctcDataset,
        sequence: ctcSequence,
        frame_index: ctcFrame,
        annotation_tier: ctcTier,
        method: ctcMethod,
      });
      setCtcFrameResult(res);
    } catch (err) {
      setCtcError(err instanceof Error ? err.message : "CTC frame verification failed.");
    } finally {
      setCtcFrameLoading(false);
    }
  };

  const handleRunCtcOfficial = async () => {
    try {
      setCtcError(null);
      setCtcOfficialLoading(true);
      const res = await runCTCOfficialEval({
        dataset_name: ctcDataset,
        sequence: ctcSequence,
        method: ctcMethod,
      });
      setCtcOfficialResult(res);
    } catch (err) {
      setCtcError(err instanceof Error ? err.message : "Official py-ctcmetrics evaluation failed.");
    } finally {
      setCtcOfficialLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {mode === "guided" && (
        <GuidedExplainer
          title="Independently Verifiable CTC Validation"
          problemSolved="Verifies segmentation predictions pixel-by-pixel against official Cell Tracking Challenge (CTC) annotations without hidden heuristics, and strictly separates custom binary pixel overlap from official py-ctcmetrics DET/SEG/TRA scores."
          algorithmLogic="Verify Frame checks dimension parity, foreground conventions (label > 0), generates 4 audit images, computes exact TP/FP/FN masks, and packages reproducible artifacts into a downloadable ZIP bundle."
          howToRead="In the TP/FP/FN overlay: Green = True Positive overlap, Red = False Positive over-segmentation, Blue/Cyan = False Negative missed ground-truth pixels."
          limitations="On sparse Gold-Truth frames (e.g. Fluo-N2DH-GOWT1), only a subset of cells are manually annotated in GT/SEG, which inflates binary False Positives relative to official CTC SEG/ST tiers."
        />
      )}

      <div className="sci-panel p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <ShieldCheck className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Single-Frame Ground-Truth Audit &amp; Official py-ctcmetrics Evaluation
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Compare CellVision masks against exact CTC TIFF ground-truth annotations or invoke full-sequence{" "}
              <code className="font-mono">py-ctcmetrics</code> (DET, SEG, TRA).
            </p>
          </div>
          {ctcCatalog?.official_evaluator.available && (
            <span
              className="rounded-full px-3 py-1 text-[11px] font-medium border"
              style={{
                backgroundColor: "var(--status-success-bg)",
                borderColor: "var(--status-success-border)",
                color: "var(--status-success-text)",
              }}
            >
              Official Evaluator Ready: {ctcCatalog.official_evaluator.package}
            </span>
          )}
        </div>

        {ctcCatalog && ctcCatalog.datasets.length > 0 ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>CTC Dataset</label>
                <select
                  value={ctcDataset}
                  onChange={(e) => {
                    const ds = e.target.value;
                    setCtcDataset(ds);
                    const match = ctcCatalog.datasets.find((d) => d.dataset_name === ds);
                    if (match) {
                      setCtcSequence(match.sequence);
                      const frames = ctcTier === "GT" ? match.gt_seg_frames : match.st_seg_frames;
                      if (frames.length > 0) setCtcFrame(frames[0]);
                    }
                  }}
                  className="sci-input w-full px-2.5 py-1.5 text-xs"
                >
                  {Array.from(new Set(ctcCatalog.datasets.map((d) => d.dataset_name))).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Sequence</label>
                <select
                  value={ctcSequence}
                  onChange={(e) => setCtcSequence(e.target.value)}
                  className="sci-input w-full px-2.5 py-1.5 font-mono text-xs"
                >
                  {ctcCatalog.datasets
                    .filter((d) => d.dataset_name === ctcDataset)
                    .map((d) => (
                      <option key={d.sequence} value={d.sequence}>
                        Seq {d.sequence} ({d.dimensions})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Annotation Tier</label>
                <select
                  value={ctcTier}
                  onChange={(e) => {
                    const nextTier = e.target.value as "GT" | "ST";
                    setCtcTier(nextTier);
                    const frames =
                      nextTier === "GT"
                        ? activeTarget?.gt_seg_frames ?? []
                        : activeTarget?.st_seg_frames ?? [];
                    if (frames.length > 0) setCtcFrame(frames[0]);
                  }}
                  className="sci-input w-full px-2.5 py-1.5 text-xs"
                >
                  <option value="GT">GT/SEG (Gold Truth)</option>
                  {(activeTarget?.st_seg_frames.length ?? 0) > 0 && (
                    <option value="ST">ST/SEG (Silver Exhaustive)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Annotated Frame</label>
                <select
                  value={ctcFrame}
                  onChange={(e) => setCtcFrame(Number(e.target.value))}
                  className="sci-input w-full px-2.5 py-1.5 font-mono text-xs"
                >
                  {availableFramesForTier.map((f) => (
                    <option key={f} value={f}>
                      Frame {String(f).padStart(3, "0")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Method</label>
                <select
                  value={ctcMethod}
                  onChange={(e) =>
                    setCtcMethod(e.target.value as "otsu" | "adaptive" | "watershed")
                  }
                  className="sci-input w-full px-2.5 py-1.5 text-xs"
                >
                  <option value="otsu">Global Otsu</option>
                  <option value="adaptive">Local Adaptive</option>
                  <option value="watershed">Otsu + Watershed</option>
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  disabled={ctcFrameLoading || availableFramesForTier.length === 0}
                  onClick={handleRunCtcFrameAudit}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
                  style={{ backgroundColor: "var(--accent-primary)" }}
                >
                  {ctcFrameLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileCheck2 className="h-3.5 w-3.5" />
                  )}
                  Verify Frame
                </button>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                <strong>Official Full-Sequence Evaluation:</strong> runs pipeline across all frames and invokes{" "}
                <code className="font-mono">ctc_metrics.evaluate_sequence</code> against{" "}
                <code className="font-mono">{ctcSequence}_GT</code>:
              </div>
              <button
                type="button"
                disabled={ctcOfficialLoading}
                onClick={handleRunCtcOfficial}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 transition"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent-border)",
                  color: "var(--accent-text)",
                }}
              >
                {ctcOfficialLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Compute Official CTC Scores (DET / SEG / TRA)
              </button>
            </div>

            {ctcError && (
              <div
                className="rounded-lg border p-3 text-xs"
                style={{
                  backgroundColor: "var(--status-danger-bg)",
                  borderColor: "var(--status-danger-border)",
                  color: "var(--status-danger-text)",
                }}
              >
                {ctcError}
              </div>
            )}

            {ctcFrameResult && (
              <div className="space-y-4 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex flex-wrap items-center justify-between gap-3 sci-panel-muted p-3.5">
                  <div className="space-y-1 text-xs">
                    <div
                      className="font-semibold flex items-center gap-1.5"
                      style={{
                        color: ctcFrameResult.validation_audit.all_checks_passed
                          ? "var(--status-success-text)"
                          : "var(--status-danger-text)",
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Convention &amp; Mapping Checks:{" "}
                      {ctcFrameResult.validation_audit.all_checks_passed ? "PASSED" : "FAILED"}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      {ctcFrameResult.validation_audit.checks.map((chk) => (
                        <div key={chk.check}>
                          • <span className="font-mono" style={{ color: "var(--text-primary)" }}>{chk.check}:</span> {chk.detail}
                        </div>
                      ))}
                    </div>
                  </div>
                  <a
                    href={getCTCVerificationExportUrl(ctcFrameResult.verification_id)}
                    download
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent-border)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Verification Bundle (ZIP)
                  </a>
                </div>

                {ctcFrameResult.validation_audit.warnings.length > 0 && (
                  <div
                    className="rounded-lg border p-3 text-xs space-y-1"
                    style={{
                      backgroundColor: "var(--status-warning-bg)",
                      borderColor: "var(--status-warning-border)",
                      color: "var(--status-warning-text)",
                    }}
                  >
                    {ctcFrameResult.validation_audit.warnings.map((w, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Direct Binary Metrics Readout */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    Direct Binary Mask Metrics (Custom Single-Frame Comparison — Distinct from Official CTC SEG)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
                    {[
                      { label: "IoU (Jaccard)", val: ctcFrameResult.binary_metrics.iou.toFixed(4) },
                      { label: "Dice (F1)", val: ctcFrameResult.binary_metrics.dice.toFixed(4) },
                      { label: "Precision", val: ctcFrameResult.binary_metrics.precision.toFixed(4) },
                      { label: "Recall", val: ctcFrameResult.binary_metrics.recall.toFixed(4) },
                      { label: "TP Pixels", val: ctcFrameResult.binary_metrics.tp_px.toLocaleString() },
                      { label: "FP Pixels", val: ctcFrameResult.binary_metrics.fp_px.toLocaleString() },
                      { label: "FN Pixels", val: ctcFrameResult.binary_metrics.fn_px.toLocaleString() },
                    ].map((item) => (
                      <div key={item.label} className="sci-panel-muted p-2.5">
                        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{item.label}</div>
                        <div className="font-mono text-sm font-semibold mt-0.5">{item.val}</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] italic" style={{ color: "var(--text-muted)" }}>
                    {ctcFrameResult.metric_scope_note}
                  </p>
                </div>

                {/* Explicit Legend */}
                <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: "var(--text-secondary)" }}>
                  <span className="font-semibold" style={{ color: "var(--text-primary)" }}>TP / FP / FN Overlay Legend:</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-sm bg-emerald-500" /> True Positive (Match)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-sm bg-red-500" /> False Positive (Over-segmented)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-sm bg-cyan-400" /> False Negative (Missed GT)
                  </span>
                </div>

                {/* 4 Synchronized Audit Panels */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <PanZoomImageViewer
                    title="1. Original Microscopy Frame"
                    src={ctcFrameResult.images_b64.original}
                    badge="Raw TIFF"
                    zoom={syncZoom}
                    onZoomChange={setSyncZoom}
                    pan={syncPan}
                    onPanChange={setSyncPan}
                  />
                  <PanZoomImageViewer
                    title="2. Ground-Truth Mask"
                    src={ctcFrameResult.images_b64.ground_truth}
                    badge={`${ctcFrameResult.annotation_tier}/SEG`}
                    zoom={syncZoom}
                    onZoomChange={setSyncZoom}
                    pan={syncPan}
                    onPanChange={setSyncPan}
                  />
                  <PanZoomImageViewer
                    title="3. Predicted Segmentation Mask"
                    src={ctcFrameResult.images_b64.predicted}
                    badge={ctcFrameResult.segmentation_method.toUpperCase()}
                    zoom={syncZoom}
                    onZoomChange={setSyncZoom}
                    pan={syncPan}
                    onPanChange={setSyncPan}
                  />
                  <PanZoomImageViewer
                    title="4. TP / FP / FN Verification Overlay"
                    src={ctcFrameResult.images_b64.overlay_tp_fp_fn}
                    badge="Green=TP · Red=FP · Cyan=FN"
                    zoom={syncZoom}
                    onZoomChange={setSyncZoom}
                    pan={syncPan}
                    onPanChange={setSyncPan}
                  />
                </div>
              </div>
            )}

            {ctcOfficialResult && (
              <div
                className="rounded-lg border p-4 space-y-2 text-xs"
                style={{
                  backgroundColor: "var(--status-info-bg)",
                  borderColor: "var(--status-info-border)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--status-info-text)" }}>
                    Official CTC Metrics ({ctcOfficialResult.evaluator}) — {ctcOfficialResult.dataset} Seq{" "}
                    {ctcOfficialResult.sequence} ({ctcOfficialResult.method.toUpperCase()})
                  </span>
                  <span className="font-mono" style={{ color: "var(--status-success-text)" }}>
                    Format Valid: {String(ctcOfficialResult.format_valid)} (
                    {ctcOfficialResult.pipeline_stats.num_frames} frames,{" "}
                    {ctcOfficialResult.pipeline_stats.num_ctc_tracklets} tracklets)
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                  {(["DET", "SEG", "TRA", "OP_CSB", "OP_CTB"] as const).map((k) => (
                    <div key={k} className="sci-panel p-2.5">
                      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>Official {k}</div>
                      <div className="font-mono text-sm font-semibold mt-0.5">
                        {ctcOfficialResult.official_ctc_metrics[k] !== undefined
                          ? Number(ctcOfficialResult.official_ctc_metrics[k]).toFixed(4)
                          : "N/A"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="sci-panel-muted p-4 text-xs" style={{ color: "var(--text-secondary)" }}>
            No local CTC datasets detected under <code className="font-mono">datasets/external/ctc/</code>. Run{" "}
            <code className="font-mono">python scripts/download_datasets.py --dataset sim</code> to enable live CTC audit verification.
          </div>
        )}
      </div>
    </div>
  );
};
