import React, { useRef, useState } from "react";
import { Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { TrackPointRecord } from "../../types/cellvision";

export interface HighlightedObjectOverlay {
  objectId: number;
  centroidX: number;
  centroidY: number;
  bboxMinRow: number;
  bboxMinCol: number;
  bboxMaxRow: number;
  bboxMaxCol: number;
}

export interface HighlightedTrackOverlay {
  trackId: number;
  points: TrackPointRecord[];
  activeFrame?: number;
}

interface PanZoomImageViewerProps {
  title: string;
  subtitle?: string;
  src: string;
  width?: number;
  height?: number;
  badge?: string;
  zoom?: number;
  onZoomChange?: (z: number) => void;
  pan?: { x: number; y: number };
  onPanChange?: (p: { x: number; y: number }) => void;
  canvasHeightClass?: string;
  highlightObject?: HighlightedObjectOverlay | null;
  highlightTrack?: HighlightedTrackOverlay | null;
}

export const PanZoomImageViewer: React.FC<PanZoomImageViewerProps> = ({
  title,
  subtitle,
  src,
  width,
  height,
  badge,
  zoom: controlledZoom,
  onZoomChange,
  pan: controlledPan,
  onPanChange,
  canvasHeightClass = "h-80 md:h-96",
  highlightObject,
  highlightTrack,
}) => {
  const [internalZoom, setInternalZoom] = useState(1);
  const [internalPan, setInternalPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const [cursorPx, setCursorPx] = useState<{ x: number; y: number } | null>(null);

  const zoom = controlledZoom ?? internalZoom;
  const pan = controlledPan ?? internalPan;

  const setZoom = (val: number) => {
    const clamped = Math.min(8, Math.max(0.5, Number(val.toFixed(2))));
    if (onZoomChange) onZoomChange(clamped);
    else setInternalZoom(clamped);
  };

  const setPan = (next: { x: number; y: number }) => {
    if (onPanChange) onPanChange(next);
    else setInternalPan(next);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom(zoom + delta);
  };

  const handleMouseDown: React.MouseEventHandler<HTMLDivElement> = (e) => {
    setDragging(true);
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (dragging) {
      setPan({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y });
    }
    const imgEl = e.currentTarget.querySelector("img");
    if (imgEl && width && height) {
      const rect = imgEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const px = Math.floor(((e.clientX - rect.left) / rect.width) * width);
        const py = Math.floor(((e.clientY - rect.top) / rect.height) * height);
        if (px >= 0 && px < width && py >= 0 && py < height) {
          setCursorPx({ x: px, y: py });
        } else {
          setCursorPx(null);
        }
      }
    }
  };

  const hasVectorOverlay = Boolean(width && height && (highlightObject || highlightTrack));

  return (
    <div className="sci-panel flex flex-col overflow-hidden">
      <div
        className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
              {title}
            </h3>
            {badge && (
              <span
                className="rounded px-2 py-0.5 text-[11px] font-medium border shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent-border)",
                  color: "var(--accent-text)",
                }}
              >
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
              {subtitle}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.25)}
            className="rounded p-1.5 transition hover:opacity-80"
            style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-surface-alt)" }}
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-xs w-12 text-center" style={{ color: "var(--text-secondary)" }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.25)}
            className="rounded p-1.5 transition hover:opacity-80"
            style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-surface-alt)" }}
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="rounded p-1.5 transition hover:opacity-80"
            style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-surface-alt)" }}
            title="Reset zoom & pan"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`relative ${canvasHeightClass} flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing`}
        style={{ backgroundColor: "var(--bg-viewer)" }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => {
          setDragging(false);
          setCursorPx(null);
        }}
      >
        <div
          className="relative max-h-full max-w-full flex items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            aspectRatio: width && height ? `${width} / ${height}` : undefined,
          }}
        >
          <img
            src={src}
            alt={title}
            draggable={false}
            style={{
              imageRendering: zoom >= 2 ? "pixelated" : "auto",
            }}
            className="max-h-full max-w-full w-full h-full object-contain block"
          />

          {hasVectorOverlay && width && height && (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {highlightObject && (
                <g>
                  <rect
                    x={highlightObject.bboxMinCol}
                    y={highlightObject.bboxMinRow}
                    width={Math.max(1, highlightObject.bboxMaxCol - highlightObject.bboxMinCol)}
                    height={Math.max(1, highlightObject.bboxMaxRow - highlightObject.bboxMinRow)}
                    fill="rgba(245, 158, 11, 0.18)"
                    stroke="#f59e0b"
                    strokeWidth={Math.max(1.2, width / 220)}
                  />
                  <circle
                    cx={highlightObject.centroidX}
                    cy={highlightObject.centroidY}
                    r={Math.max(2.2, width / 140)}
                    fill="#fbbf24"
                    stroke="#111418"
                    strokeWidth={Math.max(0.8, width / 350)}
                  />
                  <text
                    x={Math.min(width - 28, highlightObject.bboxMaxCol + 4)}
                    y={Math.max(12, highlightObject.bboxMinRow + 8)}
                    fill="#fef3c7"
                    fontSize={Math.max(10, Math.round(width / 32))}
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="600"
                  >
                    #{highlightObject.objectId}
                  </text>
                </g>
              )}

              {highlightTrack && highlightTrack.points.length > 0 && (
                <g>
                  {highlightTrack.points.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth={Math.max(1.5, width / 200)}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={highlightTrack.points
                        .map((p) => `${p.centroid_x},${p.centroid_y}`)
                        .join(" ")}
                    />
                  )}
                  {highlightTrack.points.map((pt) => {
                    const isActive = pt.frame === highlightTrack.activeFrame;
                    return (
                      <circle
                        key={`${pt.track_id}-${pt.frame}`}
                        cx={pt.centroid_x}
                        cy={pt.centroid_y}
                        r={isActive ? Math.max(3.5, width / 95) : Math.max(1.6, width / 220)}
                        fill={isActive ? "#fbbf24" : "#2dd4bf"}
                        stroke="#111418"
                        strokeWidth={Math.max(0.7, width / 380)}
                      />
                    );
                  })}
                </g>
              )}
            </svg>
          )}
        </div>

        <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded bg-black/75 px-2.5 py-1 text-[11px] font-mono text-slate-200 border border-white/15">
          <Maximize2 className="h-3 w-3 text-teal-300" />
          <span>Scroll zoom · Drag pan</span>
          {cursorPx && (
            <span className="text-teal-200 ml-1">
              ({cursorPx.x}, {cursorPx.y})
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
