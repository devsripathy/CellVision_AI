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
}

const TRACK_COLORS = [
  "#22d3ee",
  "#34d399",
  "#fbbf24",
  "#f472b6",
  "#a78bfa",
  "#fb7185",
  "#60a5fa",
  "#4ade80",
];

export const AnalysisCharts: React.FC<AnalysisChartsProps> = ({
  analysis,
  trackPoints,
  heightPx,
  widthPx,
}) => {
  const { frame_series, displacement_histogram, velocity_histogram, msd_curve, units } = analysis;

  // Group trajectories (limit to top 15 tracks for clean SVG rendering)
  const tracksById = new Map<number, TrackPointRecord[]>();
  for (const pt of trackPoints) {
    const arr = tracksById.get(pt.track_id) ?? [];
    arr.push(pt);
    tracksById.set(pt.track_id, arr);
  }
  const topTrackEntries = Array.from(tracksById.entries()).slice(0, 15);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Object Count Over Time */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">Object Count Over Time</h3>
        <p className="text-xs text-slate-400 mb-3">
          Segmented fluorescent structures per frame (units: count vs {units.temporal})
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={frame_series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="frame" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Line
                type="monotone"
                dataKey="object_count"
                name="Detected Objects"
                stroke="#22d3ee"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Mean Fluorescence Intensity Over Time */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">Mean Fluorescence Intensity Over Time</h3>
        <p className="text-xs text-slate-400 mb-3">
          Measured on un-stretched raw single-channel intensity (ADU)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={frame_series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="frame" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Line
                type="monotone"
                dataKey="mean_intensity"
                name="Mean Intensity"
                stroke="#34d399"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Step Displacement Distribution */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">Step Displacement Distribution</h3>
        <p className="text-xs text-slate-400 mb-3">
          Frame-to-frame Euclidean displacement histogram (pixels)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={displacement_histogram}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="bin_label" stroke="#94a3b8" fontSize={10} interval={1} />
              <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Bar dataKey="count" name="Steps" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Track Velocity Distribution */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">Velocity Distribution</h3>
        <p className="text-xs text-slate-400 mb-3">
          Mean track speed distribution (px/frame; calibrated unit: {units.speed})
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={velocity_histogram}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="bin_label" stroke="#94a3b8" fontSize={10} interval={1} />
              <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Bar dataKey="count" name="Tracks" fill="#a78bfa" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. 2D Object Trajectories */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">2D Spatial Trajectories (XY Field)</h3>
        <p className="text-xs text-slate-400 mb-3">
          Up to 15 longest/first tracks in image coordinate space ({widthPx} x {heightPx} px)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis type="number" dataKey="centroid_x" name="X (px)" domain={[0, widthPx]} stroke="#94a3b8" fontSize={11} />
              <YAxis type="number" dataKey="centroid_y" name="Y (px)" domain={[0, heightPx]} reversed stroke="#94a3b8" fontSize={11} />
              <ZAxis range={[25, 25]} />
              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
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
      </div>

      {/* 6. Ensemble Mean Squared Displacement */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-slate-100">Mean Squared Displacement MSD(Δt)</h3>
        <p className="text-xs text-slate-400 mb-3">
          Ensemble MSD in px² across lag frames (observed detections only, no gap interpolation)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={msd_curve}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="lag_frames" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: 12 }}
              />
              <Line
                type="monotone"
                dataKey="msd_px2"
                name="MSD (px²)"
                stroke="#fbbf24"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
