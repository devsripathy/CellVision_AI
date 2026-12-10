import React, { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { DetectionRecord } from "../../types/cellvision";

interface DetectionTableProps {
  detections: DetectionRecord[];
  currentFrame: number;
  exportCsvUrl: string;
}

export const DetectionTable: React.FC<DetectionTableProps> = ({
  detections,
  currentFrame,
  exportCsvUrl,
}) => {
  const [frameScope, setFrameScope] = useState<"current" | "all">("current");
  const [searchId, setSearchId] = useState("");

  const filtered = useMemo(() => {
    return detections.filter((d) => {
      if (frameScope === "current" && d.frame !== currentFrame) return false;
      if (searchId.trim() !== "" && !String(d.object_id).includes(searchId.trim())) return false;
      return true;
    });
  }, [detections, frameScope, currentFrame, searchId]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 bg-slate-900">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Detected Fluorescent Objects ({filtered.length})
          </h3>
          <p className="text-xs text-slate-400">
            Geometric & photometric descriptors computed on raw single-channel intensity
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFrameScope("current")}
              className={`px-2.5 py-1 rounded-md transition ${
                frameScope === "current" ? "bg-cyan-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              Frame {currentFrame}
            </button>
            <button
              type="button"
              onClick={() => setFrameScope("all")}
              className={`px-2.5 py-1 rounded-md transition ${
                frameScope === "all" ? "bg-cyan-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              All Frames ({detections.length})
            </button>
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="Filter Object ID"
              className="rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none w-36"
            />
          </div>
          <a
            href={exportCsvUrl}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[460px]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-950 text-slate-300 border-b border-slate-800">
            <tr>
              <th className="px-3 py-2.5">Frame</th>
              <th className="px-3 py-2.5">Object ID</th>
              <th className="px-3 py-2.5">Centroid (X, Y) px</th>
              <th className="px-3 py-2.5">Area (px²)</th>
              <th className="px-3 py-2.5">BBox [r0, c0, r1, c1]</th>
              <th className="px-3 py-2.5">Mean Intensity</th>
              <th className="px-3 py-2.5">Max Intensity</th>
              <th className="px-3 py-2.5">Circularity</th>
              <th className="px-3 py-2.5">Solidity</th>
              <th className="px-3 py-2.5">Eccentricity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono">
            {filtered.slice(0, 300).map((d, i) => (
              <tr key={`${d.frame}-${d.object_id}-${i}`} className="hover:bg-slate-800/40">
                <td className="px-3 py-2 text-slate-300">{d.frame}</td>
                <td className="px-3 py-2 text-cyan-300 font-semibold">#{d.object_id}</td>
                <td className="px-3 py-2 text-slate-200">
                  ({d.centroid_x.toFixed(1)}, {d.centroid_y.toFixed(1)})
                </td>
                <td className="px-3 py-2 text-slate-200">{d.area_px.toFixed(1)}</td>
                <td className="px-3 py-2 text-slate-400">
                  [{d.bbox_min_row}, {d.bbox_min_col}, {d.bbox_max_row}, {d.bbox_max_col}]
                </td>
                <td className="px-3 py-2 text-emerald-300">{d.mean_intensity.toFixed(1)}</td>
                <td className="px-3 py-2 text-emerald-200">{d.max_intensity.toFixed(1)}</td>
                <td className="px-3 py-2 text-slate-300">{d.circularity.toFixed(3)}</td>
                <td className="px-3 py-2 text-slate-300">{d.solidity.toFixed(3)}</td>
                <td className="px-3 py-2 text-slate-300">{d.eccentricity.toFixed(3)}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-slate-500 font-sans">
                  No objects match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
