import React, { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { DetectionRecord } from "../../types/cellvision";

interface DetectionTableProps {
  detections: DetectionRecord[];
  currentFrame: number;
  exportCsvUrl: string;
  selectedObject?: { frame: number; objectId: number } | null;
  onSelectDetection?: (det: DetectionRecord) => void;
}

export const DetectionTable: React.FC<DetectionTableProps> = ({
  detections,
  currentFrame,
  exportCsvUrl,
  selectedObject,
  onSelectDetection,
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
    <div className="sci-panel overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div>
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Detected Fluorescent Objects ({filtered.length})
          </h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Click any row to highlight its bounding box and centroid on the frame image.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border p-0.5 text-xs"
            style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setFrameScope("current")}
              className="px-2.5 py-1 rounded-md transition font-medium"
              style={{
                backgroundColor: frameScope === "current" ? "var(--accent-primary)" : "transparent",
                color: frameScope === "current" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              Frame {currentFrame}
            </button>
            <button
              type="button"
              onClick={() => setFrameScope("all")}
              className="px-2.5 py-1 rounded-md transition font-medium"
              style={{
                backgroundColor: frameScope === "all" ? "var(--accent-primary)" : "transparent",
                color: frameScope === "all" ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              All Frames ({detections.length})
            </button>
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2" style={{ color: "var(--text-muted)" }} />
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="Filter ID"
              className="sci-input pl-8 pr-2.5 py-1 text-xs w-32"
            />
          </div>
          <a
            href={exportCsvUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent-text)",
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[440px]">
        <table className="w-full text-left text-xs">
          <thead
            className="sticky top-0 border-b"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <tr>
              <th className="px-3 py-2.5">Frame</th>
              <th className="px-3 py-2.5">ID</th>
              <th className="px-3 py-2.5">Centroid (X, Y) px</th>
              <th className="px-3 py-2.5">Area (px²)</th>
              <th className="px-3 py-2.5">BBox [r0, c0, r1, c1]</th>
              <th className="px-3 py-2.5">Mean Raw</th>
              <th className="px-3 py-2.5">Max Raw</th>
              <th className="px-3 py-2.5">Circularity</th>
              <th className="px-3 py-2.5">Solidity</th>
              <th className="px-3 py-2.5">Eccentricity</th>
            </tr>
          </thead>
          <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
            {filtered.slice(0, 300).map((d, i) => {
              const isSelected =
                selectedObject &&
                selectedObject.frame === d.frame &&
                selectedObject.objectId === d.object_id;
              return (
                <tr
                  key={`${d.frame}-${d.object_id}-${i}`}
                  onClick={() => onSelectDetection?.(d)}
                  className="cursor-pointer transition"
                  style={{
                    backgroundColor: isSelected ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  <td className="px-3 py-2" style={{ color: "var(--text-secondary)" }}>{d.frame}</td>
                  <td className="px-3 py-2 font-semibold" style={{ color: "var(--accent-text)" }}>#{d.object_id}</td>
                  <td className="px-3 py-2">
                    ({d.centroid_x.toFixed(1)}, {d.centroid_y.toFixed(1)})
                  </td>
                  <td className="px-3 py-2">{d.area_px.toFixed(1)}</td>
                  <td className="px-3 py-2" style={{ color: "var(--text-muted)" }}>
                    [{d.bbox_min_row}, {d.bbox_min_col}, {d.bbox_max_row}, {d.bbox_max_col}]
                  </td>
                  <td className="px-3 py-2" style={{ color: "var(--status-success-text)" }}>{d.mean_intensity.toFixed(1)}</td>
                  <td className="px-3 py-2">{d.max_intensity.toFixed(1)}</td>
                  <td className="px-3 py-2" style={{ color: "var(--text-secondary)" }}>{d.circularity.toFixed(3)}</td>
                  <td className="px-3 py-2" style={{ color: "var(--text-secondary)" }}>{d.solidity.toFixed(3)}</td>
                  <td className="px-3 py-2" style={{ color: "var(--text-secondary)" }}>{d.eccentricity.toFixed(3)}</td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center font-sans" style={{ color: "var(--text-muted)" }}>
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
