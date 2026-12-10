import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  FlaskConical,
  Loader2,
  Play,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchCTCAvailable,
  getCTCVerificationExportUrl,
  getExportUrl,
  runCTCOfficialEval,
  verifyCTCFrame,
} from "../../services/api";
import type {
  AnalysisSessionData,
  CTCAvailableResponse,
  CTCFrameVerificationResult,
  CTCOfficialEvaluationResult,
  ValidationBenchmarkResult,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";

interface ValidationExportSectionProps {
  session: AnalysisSessionData;
  validationResult: ValidationBenchmarkResult | null;
  savedBenchmarks: ValidationBenchmarkResult[];
  validating: boolean;
  onRunValidation: () => Promise<void>;
}

export const ValidationExportSection: React.FC<ValidationExportSectionProps> = ({
  session,
  validationResult,
  savedBenchmarks,
  validating,
  onRunValidation,
}) => {
  // Independent CTC Single-Frame Verification & Official py-ctcmetrics State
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
        // Leave null if CTC datasets are not downloaded locally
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

  const chartData =
    validationResult?.comparisons
      .filter((c) => c.semantic_metrics !== null)
      .map((c) => ({
        method: c.method.toUpperCase(),
        IoU: c.semantic_metrics?.iou ?? 0,
        Dice: c.semantic_metrics?.dice ?? 0,
        Precision: c.semantic_metrics?.precision ?? 0,
        Recall: c.semantic_metrics?.recall ?? 0,
        ObjectF1: c.instance_metrics?.object_f1 ?? 0,
      })) ?? [];

  return (
    <div className="space-y-6">
      {/* Independently Verifiable CTC Frame Audit & Official py-ctcmetrics */}
      <div className="rounded-xl border border-cyan-500/30 bg-slate-900/80 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Independently Verifiable CTC Segmentation Audit &amp; Official Metrics
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspect exact microscopy frame vs ground-truth annotation mapping, pixel-level TP/FP/FN overlay,
              convention validation checks, and official{" "}
              <code className="text-cyan-300">py-ctcmetrics</code> (DET, SEG, TRA) scores.
            </p>
          </div>
          {ctcCatalog?.official_evaluator.available && (
            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-[11px] font-medium text-emerald-300">
              Official Evaluator: {ctcCatalog.official_evaluator.package}
            </span>
          )}
        </div>

        {ctcCatalog && ctcCatalog.datasets.length > 0 ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">CTC Dataset</label>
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
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  {Array.from(new Set(ctcCatalog.datasets.map((d) => d.dataset_name))).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Sequence</label>
                <select
                  value={ctcSequence}
                  onChange={(e) => setCtcSequence(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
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
                <label className="block text-slate-400 mb-1">Annotation Tier</label>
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
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="GT">GT/SEG (Gold Truth)</option>
                  {(activeTarget?.st_seg_frames.length ?? 0) > 0 && (
                    <option value="ST">ST/SEG (Silver Exhaustive)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Annotated Frame</label>
                <select
                  value={ctcFrame}
                  onChange={(e) => setCtcFrame(Number(e.target.value))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
                >
                  {availableFramesForTier.map((f) => (
                    <option key={f} value={f}>
                      Frame {String(f).padStart(3, "0")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Method</label>
                <select
                  value={ctcMethod}
                  onChange={(e) =>
                    setCtcMethod(e.target.value as "otsu" | "adaptive" | "watershed")
                  }
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="otsu">Global Otsu</option>
                  <option value="adaptive">Local Adaptive</option>
                  <option value="watershed">Otsu + Watershed</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-1.5">
                <button
                  type="button"
                  disabled={ctcFrameLoading || availableFramesForTier.length === 0}
                  onClick={handleRunCtcFrameAudit}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white transition"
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80">
              <div className="text-xs text-slate-400">
                Full-Sequence Official CTC Benchmark (runs CellVision pipeline across all frames &amp; invokes{" "}
                <code className="text-cyan-300">ctc_metrics.evaluate_sequence</code> against{" "}
                <code className="text-slate-300">{ctcSequence}_GT</code>):
              </div>
              <button
                type="button"
                disabled={ctcOfficialLoading}
                onClick={handleRunCtcOfficial}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-white transition"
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
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                {ctcError}
              </div>
            )}

            {ctcFrameResult && (
              <div className="space-y-4 pt-2">
                {/* Pre-metric Validation Checks & Export ZIP */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Pre-Metric Validation Checks:{" "}
                      {ctcFrameResult.validation_audit.all_checks_passed ? "PASSED" : "FAILED"}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-0.5 text-[11px] text-slate-300">
                      {ctcFrameResult.validation_audit.checks.map((chk) => (
                        <div key={chk.check}>
                          • <span className="font-mono text-cyan-300">{chk.check}:</span> {chk.detail}
                        </div>
                      ))}
                    </div>
                  </div>
                  <a
                    href={getCTCVerificationExportUrl(ctcFrameResult.verification_id)}
                    download
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30 transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Verification Bundle (ZIP)
                  </a>
                </div>

                {ctcFrameResult.validation_audit.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                    {ctcFrameResult.validation_audit.warnings.map((w, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Direct Binary Metrics Readout */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
                  {[
                    { label: "IoU (Custom Binary)", val: ctcFrameResult.binary_metrics.iou.toFixed(4), cls: "text-cyan-300" },
                    { label: "Dice (Custom Binary)", val: ctcFrameResult.binary_metrics.dice.toFixed(4), cls: "text-emerald-300" },
                    { label: "Precision", val: ctcFrameResult.binary_metrics.precision.toFixed(4), cls: "text-slate-100" },
                    { label: "Recall", val: ctcFrameResult.binary_metrics.recall.toFixed(4), cls: "text-slate-100" },
                    { label: "TP Pixels", val: String(ctcFrameResult.binary_metrics.tp_px), cls: "text-emerald-400" },
                    { label: "FP Pixels", val: String(ctcFrameResult.binary_metrics.fp_px), cls: "text-rose-400" },
                    { label: "FN Pixels", val: String(ctcFrameResult.binary_metrics.fn_px), cls: "text-cyan-400" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="text-[11px] text-slate-400">{item.label}</div>
                      <div className={`font-mono text-sm font-bold mt-0.5 ${item.cls}`}>{item.val}</div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 italic">{ctcFrameResult.metric_scope_note}</p>

                {/* 4 Labeled Visual Panels with Synchronized Pan/Zoom */}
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
                    title="4. TP / FP / FN Overlay"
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
              <div className="rounded-lg border border-purple-500/40 bg-purple-950/20 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-purple-200">
                    Official CTC Metrics ({ctcOfficialResult.evaluator}) — {ctcOfficialResult.dataset} Seq{" "}
                    {ctcOfficialResult.sequence} ({ctcOfficialResult.method.toUpperCase()})
                  </span>
                  <span className="font-mono text-emerald-300">
                    CTC Format Valid: {String(ctcOfficialResult.format_valid)} (
                    {ctcOfficialResult.pipeline_stats.num_frames} frames,{" "}
                    {ctcOfficialResult.pipeline_stats.num_ctc_tracklets} tracklets)
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                  {(["DET", "SEG", "TRA", "OP_CSB", "OP_CTB"] as const).map((k) => (
                    <div key={k} className="rounded border border-purple-500/30 bg-slate-950/80 p-2.5">
                      <div className="text-[11px] text-slate-400">Official {k}</div>
                      <div className="font-mono text-sm font-bold text-purple-300">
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
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
            No local CTC datasets detected under <code>datasets/external/ctc/</code>. Run{" "}
            <code>python scripts/download_datasets.py --dataset sim</code> to enable live CTC verification.
          </div>
        )}
      </div>

      {/* Export Centre */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <Download className="h-4 w-4 text-emerald-400" />
          Export Centre (Reproducible Scientific Tables &amp; Reports)
        </h3>
        <p className="text-xs text-slate-400 mt-0.5 mb-4">
          Download standardized CSV tables and complete JSON configuration + quantitative analysis for session{" "}
          <span className="font-mono text-cyan-300">{session.session_id}</span>
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              kind: "detections.csv" as const,
              title: "Object Detections (CSV)",
              desc: `${session.total_detections} per-object rows (centroids, area, bbox, raw intensity, shape)`,
            },
            {
              kind: "tracks.csv" as const,
              title: "Trajectory Points (CSV)",
              desc: `${session.track_points.length} frame-level linked coordinates & displacements`,
            },
            {
              kind: "track_summaries.csv" as const,
              title: "Track Summaries (CSV)",
              desc: `${session.track_summaries.length} track-level totals, speeds, confinement & gaps`,
            },
            {
              kind: "report.json" as const,
              title: "Full Pipeline Report (JSON)",
              desc: "Metadata, parameters, frame time series, MSD curve & track tables",
            },
          ].map((exp) => (
            <a
              key={exp.kind}
              href={getExportUrl(session.session_id, exp.kind)}
              download
              className="rounded-lg border border-slate-700 bg-slate-950/80 p-3.5 hover:border-emerald-500/60 hover:bg-slate-900 transition flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold text-emerald-300 flex items-center justify-between">
                  <span>{exp.title}</span>
                  <Download className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{exp.desc}</p>
              </div>
              <span className="text-[10px] font-mono text-slate-500">{exp.kind}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Live Multi-Method Validation */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-cyan-400" />
              Segmentation &amp; Tracking Benchmark Comparison (Active Session — Custom Metrics)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Compares Global Otsu, Local Adaptive, and Otsu+Watershed baselines using pixel-level IoU/Dice &amp; MOTA
            </p>
          </div>
          <button
            type="button"
            disabled={validating}
            onClick={onRunValidation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition"
          >
            {validating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Multi-Method Benchmark
          </button>
        </div>

        {!session.metadata.has_ground_truth_masks && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Ground-truth masks/trajectories are unavailable for this uploaded sequence. Quantitative IoU,
              Dice, Precision, Recall, and MOTA accuracy cannot be established; only runtime and detection
              stability are reported.
            </span>
          </div>
        )}

        {validationResult && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5">Method</th>
                    <th className="px-3 py-2.5">Runtime (ms)</th>
                    <th className="px-3 py-2.5">Detections / Tracks</th>
                    <th className="px-3 py-2.5">IoU</th>
                    <th className="px-3 py-2.5">Dice</th>
                    <th className="px-3 py-2.5">Precision / Recall</th>
                    <th className="px-3 py-2.5">Object F1</th>
                    <th className="px-3 py-2.5">MOTA / Completeness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {validationResult.comparisons.map((c) => (
                    <tr key={c.method} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-cyan-300 font-semibold uppercase">{c.method}</td>
                      <td className="px-3 py-2 text-slate-200">{c.total_pipeline_time_ms.toFixed(1)}</td>
                      <td className="px-3 py-2 text-slate-200">
                        {c.total_detections} / {c.total_tracks}
                      </td>
                      <td className="px-3 py-2 text-emerald-300">
                        {c.semantic_metrics ? c.semantic_metrics.iou.toFixed(4) : "N/A (no GT)"}
                      </td>
                      <td className="px-3 py-2 text-emerald-300">
                        {c.semantic_metrics ? c.semantic_metrics.dice.toFixed(4) : "N/A"}
                      </td>
                      <td className="px-3 py-2 text-slate-200">
                        {c.semantic_metrics
                          ? `${c.semantic_metrics.precision.toFixed(3)} / ${c.semantic_metrics.recall.toFixed(3)}`
                          : "N/A"}
                      </td>
                      <td className="px-3 py-2 text-amber-300">
                        {c.instance_metrics ? c.instance_metrics.object_f1.toFixed(4) : "N/A"}
                      </td>
                      <td className="px-3 py-2 text-purple-300">
                        {c.tracking_metrics.ground_truth_available
                          ? `${c.tracking_metrics.mota?.toFixed(3)} / ${c.tracking_metrics.mean_track_completeness?.toFixed(3)}`
                          : "N/A (no GT)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {chartData.length > 0 && (
              <div className="h-64 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="method" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 1]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="IoU" fill="#22d3ee" />
                    <Bar dataKey="Dice" fill="#34d399" />
                    <Bar dataKey="ObjectF1" fill="#fbbf24" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400 space-y-1">
              <div className="font-semibold text-slate-300">Recorded Methodological Limitations:</div>
              {validationResult.limitations.map((lim, i) => (
                <div key={i}>• {lim}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Saved Reproducible Benchmarks from results/benchmark_results.json */}
      {savedBenchmarks.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Verified Public &amp; Synthetic Benchmark Archive (results/benchmark_results.json)
            </h3>
          </div>
          {savedBenchmarks.map((bm, idx) => (
            <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">{bm.dataset_name}</span>
                <span className="font-mono text-slate-400">
                  {bm.dataset_dimensions.num_frames} frames · {bm.dataset_dimensions.width}×
                  {bm.dataset_dimensions.height} px · {bm.is_synthetic ? "Synthetic" : "Real Public Data"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Method</th>
                      <th className="py-1.5 pr-3">Time (ms)</th>
                      <th className="py-1.5 pr-3">IoU</th>
                      <th className="py-1.5 pr-3">Dice</th>
                      <th className="py-1.5 pr-3">Precision / Recall</th>
                      <th className="py-1.5 pr-3">Object F1</th>
                      <th className="py-1.5 pr-3">MOTA / Completeness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {bm.comparisons.map((c) => (
                      <tr key={c.method}>
                        <td className="py-1.5 pr-3 text-cyan-300 uppercase">{c.method}</td>
                        <td className="py-1.5 pr-3">{c.total_pipeline_time_ms.toFixed(1)}</td>
                        <td className="py-1.5 pr-3 text-emerald-300">
                          {c.semantic_metrics ? c.semantic_metrics.iou.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3 text-emerald-300">
                          {c.semantic_metrics ? c.semantic_metrics.dice.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3">
                          {c.semantic_metrics
                            ? `${c.semantic_metrics.precision.toFixed(3)} / ${c.semantic_metrics.recall.toFixed(3)}`
                            : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3 text-amber-300">
                          {c.instance_metrics ? c.instance_metrics.object_f1.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3 text-purple-300">
                          {c.tracking_metrics.ground_truth_available
                            ? `${c.tracking_metrics.mota?.toFixed(3)} / ${c.tracking_metrics.mean_track_completeness?.toFixed(3)}`
                            : "N/A"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
