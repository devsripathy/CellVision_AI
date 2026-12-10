import React from "react";
import { ClipboardList } from "lucide-react";
import type { AnalysisSessionData } from "../../types/cellvision";

interface ReproducibilityCardProps {
  session: AnalysisSessionData;
  compact?: boolean;
}

export const ReproducibilityCard: React.FC<ReproducibilityCardProps> = ({ session, compact = false }) => {
  const { metadata, config, stage_timings_ms, runtime_ms, software_version, executed_at, session_id } = session;

  return (
    <div className="sci-panel p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: "var(--border-subtle)" }}>
        <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <ClipboardList className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
          Reproducibility &amp; Experiment Record
        </h3>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded border" style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
          Session {session_id} · v{software_version ?? "1.0.0"}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="sci-panel-muted p-2.5 space-y-1">
          <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--text-muted)" }}>
            Dataset &amp; Geometry
          </div>
          <div className="font-medium truncate" title={metadata.source_name}>{metadata.source_name}</div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {metadata.num_frames} frames · {metadata.width}×{metadata.height} px · {metadata.dtype}
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            Calib: {metadata.pixel_size_um ? `${metadata.pixel_size_um} µm/px` : "Unverified (px)"},{" "}
            {metadata.frame_interval_s ? `${metadata.frame_interval_s} s/frame` : "frames"}
          </div>
        </div>

        <div className="sci-panel-muted p-2.5 space-y-1">
          <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--text-muted)" }}>
            Preprocessing Config
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-primary)" }}>
            bg={config.preprocessing.background_method}(r={config.preprocessing.background_radius})
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            gauss={config.preprocessing.gaussian_sigma}, med={config.preprocessing.median_radius}, denoise={config.preprocessing.denoise_method}
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            norm={config.preprocessing.normalization}, clahe={String(config.preprocessing.apply_clahe)}
          </div>
        </div>

        <div className="sci-panel-muted p-2.5 space-y-1">
          <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--text-muted)" }}>
            Segmentation &amp; Tracking
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-primary)" }}>
            seg={config.segmentation.method} · minArea={config.segmentation.min_object_area} px²
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            track={config.tracking.method} · search={config.tracking.search_range_px} px · mem={config.tracking.memory_frames}f
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
            minLen={config.tracking.min_track_length}f · borderClear={String(config.segmentation.clear_border)}
          </div>
        </div>

        <div className="sci-panel-muted p-2.5 space-y-1">
          <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--text-muted)" }}>
            Execution Provenance
          </div>
          <div className="font-mono text-[11px]" style={{ color: "var(--text-primary)" }}>
            Total runtime: {runtime_ms.toFixed(1)} ms
          </div>
          {stage_timings_ms && !compact && (
            <div className="font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Pre {stage_timings_ms.preprocessing_ms.toFixed(0)} · Seg {stage_timings_ms.segmentation_ms.toFixed(0)} · Trk {stage_timings_ms.tracking_ms.toFixed(0)} ms
            </div>
          )}
          <div className="font-mono text-[11px] truncate" style={{ color: "var(--text-secondary)" }} title={executed_at ?? ""}>
            {executed_at ? executed_at.replace("T", " ").slice(0, 19) + " UTC" : "Timestamp on session run"}
          </div>
        </div>
      </div>
    </div>
  );
};
