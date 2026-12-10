import React, { useState } from "react";
import { AlertCircle, BarChart3, Download, Table2 } from "lucide-react";
import { getExportUrl } from "../../services/api";
import type { AnalysisSessionData, ExperimentMode } from "../../types/cellvision";
import { AnalysisCharts } from "../Charts/AnalysisCharts";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface QuantitativeAnalysisSectionProps {
  session: AnalysisSessionData;
  mode: ExperimentMode;
}

export const QuantitativeAnalysisSection: React.FC<QuantitativeAnalysisSectionProps> = ({
  session,
  mode,
}) => {
  const [inspectView, setInspectView] = useState<"frame_series" | "msd" | "tracks">("frame_series");
  const { metadata, analysis, track_points, track_summaries } = session;
  const { summary, units, frame_series, msd_curve } = analysis;

  const hasSpatial = metadata.pixel_size_um !== null;
  const hasTemporal = metadata.frame_interval_s !== null;

  return (
    <div className="space-y-6">
      {mode === "guided" && (
        <GuidedExplainer
          title="Quantitative Motion & Photometry Analysis"
          problemSolved="Transforms raw segmented pixel masks and linked coordinates into biophysical kinetics: population stability, photobleaching checks, velocity distributions, and Mean Squared Displacement (MSD)."
          algorithmLogic="Every metric honors measured calibration headers. When physical pixel size (µm/px) or frame interval (s/frame) is unavailable, values remain strictly in pixels and frames without fabricating micrometers."
          howToRead="Hover over any chart point for exact numbers, read the interpretation caption below each panel, or inspect the underlying numerical tables below."
          limitations="Ensemble MSD flattens out at large time lags because fewer long track pairs contribute; always check Num Pairs before over-interpreting tail curvature."
        />
      )}

      {/* Calibration Header & Export Actions */}
      <div className="sci-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <BarChart3 className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
            Quantitative Dynamics &amp; Photometry Dashboard
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Active Dataset: <span className="font-medium">{metadata.source_name}</span> · Spatial:{" "}
            <span className="font-mono">{hasSpatial ? `${metadata.pixel_size_um} µm/px` : "Unverified (pixels)"}</span> · Temporal:{" "}
            <span className="font-mono">{hasTemporal ? `${metadata.frame_interval_s} s/frame` : "Unverified (frames)"}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={getExportUrl(session.session_id, "track_summaries.csv")}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Track Metrics CSV
          </a>
          <a
            href={getExportUrl(session.session_id, "report.json")}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent-text)",
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Quantitative JSON
          </a>
        </div>
      </div>

      {(!hasSpatial || !hasTemporal) && (
        <div
          className="flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--status-info-bg)",
            borderColor: "var(--status-info-border)",
            color: "var(--status-info-text)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong>Calibration Notice:</strong>{" "}
            {!hasSpatial && !hasTemporal
              ? "Spatial (µm/px) and temporal (s/frame) calibration values are unavailable for this dataset. All kinematics remain accurately expressed in native pixels and frames."
              : !hasSpatial
              ? "Spatial pixel size (µm/px) is unavailable; distances remain in pixels."
              : "Temporal frame interval (s/frame) is unavailable; velocities remain per-frame."}
          </div>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="sci-panel p-3">
          <div style={{ color: "var(--text-muted)" }}>Median Step Length</div>
          <div className="font-mono text-lg font-semibold mt-0.5">
            {summary.median_step_displacement_px.toFixed(2)} px
          </div>
        </div>
        <div className="sci-panel p-3">
          <div style={{ color: "var(--text-muted)" }}>Mean Track Speed</div>
          <div className="font-mono text-lg font-semibold mt-0.5">
            {summary.mean_track_speed_px_per_frame.toFixed(2)} px/frame
          </div>
        </div>
        <div className="sci-panel p-3">
          <div style={{ color: "var(--text-muted)" }}>Mean Track Duration</div>
          <div className="font-mono text-lg font-semibold mt-0.5">
            {summary.mean_track_duration_frames.toFixed(1)} {units.temporal}
          </div>
        </div>
        <div className="sci-panel p-3">
          <div style={{ color: "var(--text-muted)" }}>Gap Events Bridged</div>
          <div className="font-mono text-lg font-semibold mt-0.5">
            {summary.gap_events_bridged}
          </div>
        </div>
      </div>

      {/* All 6 Charts */}
      <AnalysisCharts
        analysis={analysis}
        trackPoints={track_points}
        heightPx={metadata.height}
        widthPx={metadata.width}
        datasetName={metadata.source_name}
        hasSpatialCalib={hasSpatial}
        hasTemporalCalib={hasTemporal}
      />

      {/* Inspectable Data Table */}
      <div className="sci-panel overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Table2 className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
            Inspect Underlying Quantitative Data Points
          </div>
          <div
            className="inline-flex rounded-lg border p-0.5 text-xs"
            style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}
          >
            {[
              { id: "frame_series" as const, label: "Frame Series" },
              { id: "msd" as const, label: "MSD Curve" },
              { id: "tracks" as const, label: "Track Summaries" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setInspectView(t.id)}
                className="px-2.5 py-1 rounded-md transition font-medium"
                style={{
                  backgroundColor: inspectView === t.id ? "var(--accent-primary)" : "transparent",
                  color: inspectView === t.id ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-72">
          {inspectView === "frame_series" && (
            <table className="w-full text-left text-xs font-mono">
              <thead
                className="border-b"
                style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                <tr>
                  <th className="px-3 py-2">Frame</th>
                  <th className="px-3 py-2">Objects</th>
                  <th className="px-3 py-2">Mean Area (px²)</th>
                  <th className="px-3 py-2">Mean Intensity (ADU)</th>
                  <th className="px-3 py-2">Mean Step Disp (px)</th>
                  <th className="px-3 py-2">Mean Speed (px/f)</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {frame_series.map((pt) => (
                  <tr key={pt.frame}>
                    <td className="px-3 py-1.5">{pt.frame}</td>
                    <td className="px-3 py-1.5">{pt.object_count}</td>
                    <td className="px-3 py-1.5">{pt.mean_area_px.toFixed(1)}</td>
                    <td className="px-3 py-1.5">{pt.mean_intensity.toFixed(1)}</td>
                    <td className="px-3 py-1.5">{pt.mean_displacement_px.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{pt.mean_speed_px_per_frame.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {inspectView === "msd" && (
            <table className="w-full text-left text-xs font-mono">
              <thead
                className="border-b"
                style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                <tr>
                  <th className="px-3 py-2">Lag Δt (frames)</th>
                  <th className="px-3 py-2">Mean Squared Displacement (px²)</th>
                  <th className="px-3 py-2">Std Dev (px²)</th>
                  <th className="px-3 py-2">Contributing Pairs</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {msd_curve.map((m) => (
                  <tr key={m.lag_frames}>
                    <td className="px-3 py-1.5">{m.lag_frames}</td>
                    <td className="px-3 py-1.5">{m.msd_px2.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{m.std_px2.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{m.num_pairs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {inspectView === "tracks" && (
            <table className="w-full text-left text-xs font-mono">
              <thead
                className="border-b"
                style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                <tr>
                  <th className="px-3 py-2">Track ID</th>
                  <th className="px-3 py-2">Observed Frames</th>
                  <th className="px-3 py-2">Total Distance (px)</th>
                  <th className="px-3 py-2">Net Displacement (px)</th>
                  <th className="px-3 py-2">Mean Speed (px/f)</th>
                  <th className="px-3 py-2">Confinement</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {track_summaries.map((t) => (
                  <tr key={t.track_id}>
                    <td className="px-3 py-1.5">T{t.track_id}</td>
                    <td className="px-3 py-1.5">{t.observed_frames}</td>
                    <td className="px-3 py-1.5">{t.total_distance_px.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{t.net_displacement_px.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{t.mean_speed_px_per_frame.toFixed(3)}</td>
                    <td className="px-3 py-1.5">{t.confinement_ratio.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
