import React, { useEffect, useMemo, useState } from "react";
import { Activity, Info, Loader2, Play } from "lucide-react";
import type {
  AnalysisSessionData,
  ExperimentMode,
  FrameVisuals,
  TrackingConfig,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface TrackingSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  mode: ExperimentMode;
  running: boolean;
  tailLength: number;
  onTailLengthChange: (v: number) => void;
  onApply: (nextTracking: TrackingConfig) => Promise<void>;
}

export const TrackingSection: React.FC<TrackingSectionProps> = ({
  session,
  frameVisuals,
  mode,
  running,
  tailLength,
  onTailLengthChange,
  onApply,
}) => {
  const [draft, setDraft] = useState<TrackingConfig>(session.config.tracking);
  const [selectedTrackId, setSelectedTrackId] = useState<number | "all">("all");

  useEffect(() => {
    setDraft(session.config.tracking);
    setSelectedTrackId("all");
  }, [session.session_id, session.config.tracking]);

  const highlightedTrackPoints = useMemo(() => {
    if (selectedTrackId === "all") return null;
    return session.track_points
      .filter((p) => p.track_id === selectedTrackId)
      .sort((a, b) => a.frame - b.frame);
  }, [session.track_points, selectedTrackId]);

  if (!frameVisuals) {
    return <div className="text-sm" style={{ color: "var(--text-secondary)" }}>Loading tracking visuals...</div>;
  }

  const { metadata, track_summaries, analysis } = session;
  const { units } = analysis;
  const filteredSummaries =
    selectedTrackId === "all"
      ? track_summaries
      : track_summaries.filter((t) => t.track_id === selectedTrackId);

  return (
    <div className="space-y-5">
      {mode === "guided" && (
        <GuidedExplainer
          title="Multi-Frame Linking & Particle Tracking"
          problemSolved="Associates per-frame object detections over time into persistent trajectories so displacements, velocities, confinement ratios, and Mean Squared Displacement (MSD) can be measured."
          algorithmLogic="Trackpy (Crocker–Grier) and Hungarian nearest-neighbor matching solve global frame-to-frame assignment within search_range_px, optionally bridging transient missing detections across up to memory_frames."
          parameterEffects="Higher search_range_px captures fast motion but increases false swaps in dense crowds. Higher memory_frames preserves IDs across brief blinks/dimming."
          howToRead="Click any track row in the summary table to highlight its complete trajectory polyline and active-frame position directly on the image viewer."
          limitations="Important: Gap bridging links temporally interrupted detections and does NOT establish cell-division lineage or parent-daughter mitosis trees."
        />
      )}

      {/* Tracking Controls */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <Activity className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Multi-Frame Tracking Controls
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Units: <span className="font-mono">{units.spatial}, {units.temporal} ({units.speed})</span> · Missing detections are bridged without fabricating intermediate coordinates.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => onApply(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Tracking
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Linking Engine</label>
            <select
              value={draft.method}
              onChange={(e) => setDraft({ ...draft, method: e.target.value as TrackingConfig["method"] })}
              className="sci-input w-full px-2.5 py-1.5 text-xs"
            >
              <option value="trackpy">Trackpy (Crocker–Grier)</option>
              <option value="nearest_neighbor">Hungarian Nearest-Neighbor</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span style={{ color: "var(--text-secondary)" }}>Search Range</span>
              <span className="font-mono">{draft.search_range_px} px</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={draft.search_range_px}
              onChange={(e) => setDraft({ ...draft, search_range_px: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span style={{ color: "var(--text-secondary)" }}>Memory Gap</span>
              <span className="font-mono">{draft.memory_frames} frames</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              value={draft.memory_frames}
              onChange={(e) => setDraft({ ...draft, memory_frames: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Min Track Length</label>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.min_track_length}
              onChange={(e) => setDraft({ ...draft, min_track_length: Number(e.target.value) })}
              className="sci-input w-full px-2.5 py-1 font-mono text-xs"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span style={{ color: "var(--text-secondary)" }}>Overlay Tail</span>
              <span className="font-mono">{tailLength} frames</span>
            </div>
            <input
              type="range"
              min={2}
              max={40}
              value={tailLength}
              onChange={(e) => onTailLengthChange(Number(e.target.value))}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>
        </div>

        <div
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--status-info-bg)",
            borderColor: "var(--status-info-border)",
            color: "var(--status-info-text)",
          }}
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            Methodological scope: Frame-to-frame gap bridging maintains track identity across brief dropouts and does <strong>not</strong> infer cell division or parent-daughter lineage.
          </span>
        </div>
      </div>

      {/* Interactive Viewer + Track Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`Trajectory Overlay (Frame #${frameVisuals.frame})`}
          subtitle={
            selectedTrackId === "all"
              ? `${track_summaries.length} active tracks · tail=${tailLength} frames`
              : `Highlighting full trajectory for Track T${selectedTrackId}`
          }
          src={frameVisuals.tracking_overlay_b64}
          width={metadata.width}
          height={metadata.height}
          badge={selectedTrackId === "all" ? "All Tracks" : `T${selectedTrackId} Highlighted`}
          highlightTrack={
            highlightedTrackPoints
              ? {
                  trackId: Number(selectedTrackId),
                  points: highlightedTrackPoints,
                  activeFrame: frameVisuals.frame,
                }
              : null
          }
        />

        <div className="sci-panel overflow-hidden flex flex-col">
          <div
            className="flex items-center justify-between gap-2 border-b px-4 py-3"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <div>
              <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Track Summaries ({track_summaries.length})
              </h4>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Click any row to isolate and inspect its trajectory on the frame.
              </p>
            </div>
            <select
              value={selectedTrackId === "all" ? "all" : String(selectedTrackId)}
              onChange={(e) =>
                setSelectedTrackId(e.target.value === "all" ? "all" : Number(e.target.value))
              }
              className="sci-input px-2.5 py-1 text-xs"
            >
              <option value="all">All Tracks</option>
              {track_summaries.map((t) => (
                <option key={t.track_id} value={t.track_id}>
                  Track T{t.track_id}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto max-h-80 md:max-h-96">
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
                  <th className="px-3 py-2">Track</th>
                  <th className="px-3 py-2">Span (Obs/Gap)</th>
                  <th className="px-3 py-2">Dist ({units.spatial})</th>
                  <th className="px-3 py-2">Net ({units.spatial})</th>
                  <th className="px-3 py-2">Speed ({units.speed})</th>
                  <th className="px-3 py-2">Confinement</th>
                </tr>
              </thead>
              <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                {filteredSummaries.map((t) => {
                  const selected = selectedTrackId === t.track_id;
                  return (
                    <tr
                      key={t.track_id}
                      onClick={() => setSelectedTrackId(selected ? "all" : t.track_id)}
                      className="cursor-pointer transition"
                      style={{
                        backgroundColor: selected ? "var(--accent-soft)" : "transparent",
                      }}
                    >
                      <td className="px-3 py-2 font-semibold" style={{ color: "var(--accent-text)" }}>
                        T{t.track_id}
                      </td>
                      <td className="px-3 py-2">
                        {t.start_frame}→{t.end_frame} ({t.observed_frames}/{t.missing_frames})
                      </td>
                      <td className="px-3 py-2">
                        {t.total_distance_um !== null
                          ? t.total_distance_um.toFixed(2)
                          : t.total_distance_px.toFixed(2)}
                      </td>
                      <td className="px-3 py-2">
                        {t.net_displacement_um !== null
                          ? t.net_displacement_um.toFixed(2)
                          : t.net_displacement_px.toFixed(2)}
                      </td>
                      <td className="px-3 py-2" style={{ color: "var(--status-success-text)" }}>
                        {t.mean_speed_um_per_s !== null
                          ? t.mean_speed_um_per_s.toFixed(4)
                          : t.mean_speed_px_per_frame.toFixed(3)}
                      </td>
                      <td className="px-3 py-2" style={{ color: "var(--text-secondary)" }}>
                        {t.confinement_ratio.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
                {filteredSummaries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center font-sans" style={{ color: "var(--text-muted)" }}>
                      No tracks satisfy min_track_length={session.config.tracking.min_track_length}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
