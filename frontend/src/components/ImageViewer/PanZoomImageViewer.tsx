import React, { useRef, useState } from "react";
import { Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";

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

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5 bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
            {badge && (
              <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-medium text-cyan-300 border border-cyan-500/30">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.25)}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-xs text-slate-300 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.25)}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
            title="Reset zoom & pan"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className="relative h-80 md:h-96 bg-black flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => {
          setDragging(false);
          setCursorPx(null);
        }}
      >
        <img
          src={src}
          alt={title}
          draggable={false}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            imageRendering: zoom >= 2 ? "pixelated" : "auto",
          }}
          className="max-h-full max-w-full object-contain transition-transform duration-75"
        />
        <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded bg-slate-950/85 px-2 py-1 text-[11px] font-mono text-slate-300 border border-slate-800">
          <Maximize2 className="h-3 w-3 text-cyan-400" />
          <span>Scroll to zoom · Drag to pan</span>
          {cursorPx && (
            <span className="text-emerald-300 ml-1">
              (x={cursorPx.x}, y={cursorPx.y})
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
