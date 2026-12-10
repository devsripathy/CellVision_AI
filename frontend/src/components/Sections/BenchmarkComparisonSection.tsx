import React from "react";
import { AlertCircle, CheckCircle2, FlaskConical, Loader2, Play } from "lucide-react";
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
import type {
  AnalysisSessionData,
  ExperimentMode,
  ValidationBenchmarkResult,
} from "../../types/cellvision";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface BenchmarkComparisonSectionProps {
  session: AnalysisSessionData;
  mode: ExperimentMode;
  validationResult: ValidationBenchmarkResult | null;
  savedBenchmarks: ValidationBenchmarkResult[];
  validating: boolean;
  onRunValidation: () => Promise<void>;
}

export const BenchmarkComparisonSection: React.FC<BenchmarkComparisonSectionProps> = ({
  session,
  mode,
  validationResult,
  savedBenchmarks,
  validating,
  onRunValidation,
}) => {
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
      {mode === "guided" && (
        <GuidedExplainer
          title="Multi-Method Benchmark Comparison"
          problemSolved="Evaluates speed vs segmentation/tracking accuracy trade-offs across Global Otsu, Local Adaptive, and Intensity-Guided Watershed under fixed preprocessing and tracking settings."
          algorithmLogic="When ground-truth masks exist, compares binary pixel IoU, Dice, precision/recall, Hungarian-matched instance F1, and MOTA tracking accuracy. Without ground truth, reports deterministic runtime and object-count stability."
          howToRead="Higher Object F1 paired with higher IoU signals clean instance separation without merging touching nuclei."
          limitations="MOTA and completeness are only populated when ground-truth tracking labels accompany the stack."
        />
      )}

      {/* Live Benchmark Runner */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <FlaskConical className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Active Session Multi-Method Comparison
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Dataset: {session.metadata.source_name} · Side-by-side comparison across Otsu, Adaptive, and Watershed
            </p>
          </div>
          <button
            type="button"
            disabled={validating}
            onClick={onRunValidation}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            {validating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Multi-Method Benchmark
          </button>
        </div>

        {!session.metadata.has_ground_truth_masks && (
          <div
            className="flex items-start gap-2 rounded-lg border p-3 text-xs"
            style={{
              backgroundColor: "var(--status-warning-bg)",
              borderColor: "var(--status-warning-border)",
              color: "var(--status-warning-text)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Ground-truth masks/trajectories are unavailable for this stack. Accuracy metrics (IoU, Dice, Object F1, MOTA) cannot be computed; only runtime and detection/track counts are compared.
            </span>
          </div>
        )}

        {validationResult && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className="border-b"
                  style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                >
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
                <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                  {validationResult.comparisons.map((c) => (
                    <tr key={c.method}>
                      <td className="px-3 py-2 font-semibold uppercase" style={{ color: "var(--accent-text)" }}>
                        {c.method}
                      </td>
                      <td className="px-3 py-2">{c.total_pipeline_time_ms.toFixed(1)}</td>
                      <td className="px-3 py-2">
                        {c.total_detections} / {c.total_tracks}
                      </td>
                      <td className="px-3 py-2" style={{ color: "var(--status-success-text)" }}>
                        {c.semantic_metrics ? c.semantic_metrics.iou.toFixed(4) : "N/A (no GT)"}
                      </td>
                      <td className="px-3 py-2" style={{ color: "var(--status-success-text)" }}>
                        {c.semantic_metrics ? c.semantic_metrics.dice.toFixed(4) : "N/A"}
                      </td>
                      <td className="px-3 py-2">
                        {c.semantic_metrics
                          ? `${c.semantic_metrics.precision.toFixed(3)} / ${c.semantic_metrics.recall.toFixed(3)}`
                          : "N/A"}
                      </td>
                      <td className="px-3 py-2">
                        {c.instance_metrics ? c.instance_metrics.object_f1.toFixed(4) : "N/A"}
                      </td>
                      <td className="px-3 py-2">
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
              <div className="h-64 sci-panel-muted p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="method" stroke="var(--chart-axis)" fontSize={11} />
                    <YAxis domain={[0, 1]} stroke="var(--chart-axis)" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--chart-tooltip-bg)",
                        borderColor: "var(--chart-tooltip-border)",
                        fontSize: 12,
                        color: "var(--text-primary)",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="IoU" fill="#0f766e" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Dice" fill="#2563eb" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="ObjectF1" fill="#d97706" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="sci-panel-muted p-3 text-xs space-y-1" style={{ color: "var(--text-secondary)" }}>
              <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                Methodological Limitations Recorded:
              </div>
              {validationResult.limitations.map((lim, i) => (
                <div key={i}>• {lim}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Saved Reproducible Benchmark Archive */}
      {savedBenchmarks.length > 0 && (
        <div className="sci-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" style={{ color: "var(--status-success-text)" }} />
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Saved Public &amp; Synthetic Benchmark Archive (results/benchmark_results.json)
            </h3>
          </div>
          {savedBenchmarks.map((bm, idx) => (
            <div key={idx} className="sci-panel-muted p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{bm.dataset_name}</span>
                <span className="font-mono" style={{ color: "var(--text-muted)" }}>
                  {bm.dataset_dimensions.num_frames} frames · {bm.dataset_dimensions.width}×
                  {bm.dataset_dimensions.height} px · {bm.is_synthetic ? "Synthetic/Simulated" : "Real Public Data"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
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
                  <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                    {bm.comparisons.map((c) => (
                      <tr key={c.method}>
                        <td className="py-1.5 pr-3 font-semibold uppercase" style={{ color: "var(--accent-text)" }}>
                          {c.method}
                        </td>
                        <td className="py-1.5 pr-3">{c.total_pipeline_time_ms.toFixed(1)}</td>
                        <td className="py-1.5 pr-3" style={{ color: "var(--status-success-text)" }}>
                          {c.semantic_metrics ? c.semantic_metrics.iou.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3" style={{ color: "var(--status-success-text)" }}>
                          {c.semantic_metrics ? c.semantic_metrics.dice.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3">
                          {c.semantic_metrics
                            ? `${c.semantic_metrics.precision.toFixed(3)} / ${c.semantic_metrics.recall.toFixed(3)}`
                            : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3">
                          {c.instance_metrics ? c.instance_metrics.object_f1.toFixed(4) : "N/A"}
                        </td>
                        <td className="py-1.5 pr-3">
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
