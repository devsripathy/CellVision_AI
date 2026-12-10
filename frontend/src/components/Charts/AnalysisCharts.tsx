import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { QuantitativeAnalysis, TrackPointRecord } from "../../types/cellvision";

interface AnalysisChartsProps {
  analysis: QuantitativeAnalysis;
  trackPoints: TrackPointRecord[];
  heightPx: number;
  widthPx: number;
  datasetName: string;
  hasSpatialCalib: boolean;
  hasTemporalCalib: boolean;
}

const TRACK_COLORS = [
  "#0f766e",
  "#2563eb",
  "#d97706",
  "#9333ea",
  "#dc2626",
  "#059669",
  "#0284c7",
  "#c026d3",
];

export const AnalysisCharts: React.FC<AnalysisChartsProps> = ({
  analysis,
  trackPoints,
  heightPx,
  widthPx,
  datasetName,
  hasSpatialCalib,
  hasTemporalCalib,
}) => {
  const { frame_series, displacement_histogram, velocity_histogram, msd_curve, units, summary } =
    analysis;

  const tracksById = new Map<number, TrackPointRecord[]>();
  for (const pt of trackPoints) {
    const arr = tracksById.get(pt.track_id) ?? [];
    arr.push(pt);
    tracksById.set(pt.track_id, arr);
  }
  const topTrackEntries = Array.from(tracksById.entries()).slice(0, 15);

  const tooltipStyle = {
    backgroundColor: "var(--chart-tooltip-bg)",
    borderColor: "var(--chart-tooltip-border)",
    color: "var(--text-primary)",
    fontSize: 12,
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Object Count Over Time */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            1. Segmented Object Count Over Time
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Dataset: {datasetName} · Mean {summary.mean_objects_per_frame.toFixed(1)} objects/{units.temporal}
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={frame_series} margin={{ top: 8, right: 12, bottom: 20, left: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="frame"
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: `Time (${units.temporal})`, position: "insideBottom", offset: -12, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                stroke="var(--chart-axis)"
                fontSize={11}
                allowDecimals={false}
                label={{ value: "Object Count", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="object_count"
                name="Detected Objects"
                stroke="#0f766e"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Tracks population stability across frames. Sharp drops typically reflect focus drift, photobleaching, or cells exiting the field of view.
        </p>
      </div>

      {/* 2. Mean Fluorescence Intensity Over Time */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            2. Mean Raw Fluorescence Intensity Over Time
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Dataset: {datasetName} · Un-stretched camera Analog-to-Digital Units (ADU) inside masks
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={frame_series} margin={{ top: 8, right: 12, bottom: 20, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="frame"
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: `Time (${units.temporal})`, position: "insideBottom", offset: -12, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: "Mean Intensity (ADU)", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="mean_intensity"
                name="Mean Intensity (ADU)"
                stroke="#0284c7"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Monotonic downward trends quantify fluorescence photobleaching or focal plane drift without normalization artifacts.
        </p>
      </div>

      {/* 3. Step Displacement Distribution */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            3. Frame-to-Frame Step Displacement Distribution
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Euclidean step length histogram · Median {summary.median_step_displacement_px.toFixed(2)} px
            {!hasSpatialCalib && " (uncalibrated spatial axis: pixels)"}
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={displacement_histogram} margin={{ top: 8, right: 12, bottom: 22, left: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="bin_label"
                stroke="var(--chart-axis)"
                fontSize={10}
                interval={1}
                label={{ value: "Step Displacement Bin (pixels)", position: "insideBottom", offset: -14, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                stroke="var(--chart-axis)"
                fontSize={11}
                allowDecimals={false}
                label={{ value: "Step Count", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Steps" fill="#2563eb" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Right-skewed tails indicate burst motility or occasional gap-bridged jumps; verify extreme bins do not exceed realistic single-frame displacement.
        </p>
      </div>

      {/* 4. Track Velocity Distribution */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            4. Mean Track Velocity Distribution
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Average speed across {summary.total_tracks} linked tracks · Mean{" "}
            {summary.mean_track_speed_px_per_frame.toFixed(2)} px/frame
            {hasSpatialCalib && hasTemporalCalib ? ` (calibrated: ${units.speed})` : " (uncalibrated px/frame)"}
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={velocity_histogram} margin={{ top: 8, right: 12, bottom: 22, left: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="bin_label"
                stroke="var(--chart-axis)"
                fontSize={10}
                interval={1}
                label={{ value: `Speed Bin (${units.speed})`, position: "insideBottom", offset: -14, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                stroke="var(--chart-axis)"
                fontSize={11}
                allowDecimals={false}
                label={{ value: "Track Count", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Tracks" fill="#9333ea" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Separates nearly stationary objects from fast-migrating subpopulations across the sequence.
        </p>
      </div>

      {/* 5. 2D Spatial Trajectories */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            5. 2D Spatial Trajectories (XY Image Field)
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Up to 15 linked tracks in native sensor coordinates ({widthPx} × {heightPx} px; origin top-left)
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, bottom: 20, left: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                type="number"
                dataKey="centroid_x"
                name="X"
                unit=" px"
                domain={[0, widthPx]}
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: "X Position (pixels)", position: "insideBottom", offset: -12, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                type="number"
                dataKey="centroid_y"
                name="Y"
                unit=" px"
                domain={[0, heightPx]}
                reversed
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: "Y Position (pixels)", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <ZAxis range={[25, 25]} />
              <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              {topTrackEntries.map(([tid, pts], idx) => (
                <Scatter
                  key={tid}
                  name={`T${tid}`}
                  data={pts}
                  fill={TRACK_COLORS[idx % TRACK_COLORS.length]}
                  line={{ stroke: TRACK_COLORS[idx % TRACK_COLORS.length], strokeWidth: 1.5 }}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Reveals directional migration bias, global stage drift, or locally confined trajectories in image XY space.
        </p>
      </div>

      {/* 6. Ensemble Mean Squared Displacement */}
      <div className="sci-panel p-4 space-y-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            6. Ensemble Mean Squared Displacement — MSD(Δt)
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Observed-detection pairs only (no synthetic gap interpolation), in px² vs time lag ({units.temporal})
          </p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={msd_curve} margin={{ top: 8, right: 12, bottom: 20, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis
                dataKey="lag_frames"
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: `Time Lag Δt (${units.temporal})`, position: "insideBottom", offset: -12, fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <YAxis
                stroke="var(--chart-axis)"
                fontSize={11}
                label={{ value: "MSD (px²)", angle: -90, position: "insideLeft", fill: "var(--chart-axis)", fontSize: 11 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="msd_px2"
                name="MSD (px²)"
                stroke="#d97706"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
          Interpretation: Linear MSD(Δt) suggests diffusive Brownian motion; upward curvature indicates directed transport; plateau indicates spatial confinement.
        </p>
      </div>
    </div>
  );
};
