import React, { useState } from "react";
import { Activity, Loader2, Play } from "lucide-react";
import type { AnalysisSessionData, FrameVisuals, TrackingConfig } from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";

interface TrackingSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  running: boolean;
  tailLength: number;
  onTailLengthChange: (v: number) => void;
  onApply: (nextTracking: TrackingConfig) => Promise<void>;
}

export const TrackingSection: React.FC<TrackingSectionProps> = ({
  session,
  frameVisuals,
  running,
  tailLength,
  onTailLengthChange,
  onApply,
}) => {
  const [draft, setDraft] = useState<TrackingConfig>(session.config.tracking);
  const [selectedTrackId, setSelectedTrackId] = useState<number | "all">("all");

  React.useEffect(() => {
    setDraft(session.config.tracking);
    setSelectedTrackId("all");
  }, [session.session_id, session.config.tracking]);

  if (!frameVisuals) {
    return <div className="text-sm text-slate-400">Loading tracking visuals...</div>;
  }

  const { metadata, track_summaries, analysis } = session;
  const { units } = analysis;
  const filteredSummaries =
    selectedTrackId === "all"
      ? track_summaries
      : track_summaries.filter((t) => t.track_id === selectedTrackId);

  return (
    <div className="space-y-5">
      {/* Tracking Controls */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Activity className="h-4 w-4 text-purple-400" />
              Multi-Frame Linking &amp; Trajectory Controls
            </h3>
            <p className="text-xs text-slate-400">
              Missing detections are bridged up to memory frames without inventing coordinates. Units:{" "}
              <span className="font-mono text-cyan-300">
                {units.spatial}, {units.temporal} ({units.speed})
              </span>
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => onApply(draft)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Tracking
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Linking Engine</label>
            <select
              value={draft.method}
              onChange={(e) =>
                setDraft({ ...draft, method: e.target.value as TrackingConfig["method"] })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
            >
              <option value="trackpy">Trackpy (Crocker-Grier)</option>
              <option value="nearest_neighbor">Hungarian Nearest-Neighbor</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">
              Search Range ({draft.search_range_px} px)
            </label>
            <input
              type="range"
              min={5}
              max={100}
              value={draft.search_range_px}
              onChange={(e) => setDraft({ ...draft, search_range_px: Number(e.target.value) })}
              className="w-full accent-purple-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Memory Gap ({draft.memory_frames} frames)</label>
            <input
              type="range"
              min={0}
              max={8}
              value={draft.memory_frames}
              onChange={(e) => setDraft({ ...draft, memory_frames: Number(e.target.value) })}
              className="w-full accent-purple-400"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Min Track Length</label>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.min_track_length}
              onChange={(e) => setDraft({ ...draft, min_track_length: Number(e.target.value) })}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Overlay Tail ({tailLength} frames)</label>
            <input
              type="range"
              min={2}
              max={40}
              value={tailLength}
              onChange={(e) => onTailLengthChange(Number(e.target.value))}
              className="w-full accent-purple-400"
            />
          </div>
        </div>
      </div>

      {/* Trajectory Overlay + Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PanZoomImageViewer
          title={`Trajectory Overlay (Frame #${frameVisuals.frame})`}
          subtitle={`${track_summaries.length} active tracks · tail length=${tailLength} frames`}
          src={frameVisuals.tracking_overlay_b64}
          width={metadata.width}
          height={metadata.height}
          badge="Tracked IDs"
        />

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 bg-slate-900">
            <div>
              <h4 className="text-sm font-semibold text-slate-100">
                Track Summaries ({track_summaries.length})
              </h4>
              <p className="text-xs text-slate-400">
                Observed frames vs span explicitly reflect gap occurrences
              </p>
            </div>
            <select
              value={selectedTrackId === "all" ? "all" : String(selectedTrackId)}
              onChange={(e) =>
                setSelectedTrackId(e.target.value === "all" ? "all" : Number(e.target.value))
              }
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100"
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
              <thead className="sticky top-0 bg-slate-950 text-slate-300 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Track</th>
                  <th className="px-3 py-2">Frames (Obs/Miss)</th>
                  <th className="px-3 py-2">Total Dist ({units.spatial})</th>
                  <th className="px-3 py-2">Net Disp ({units.spatial})</th>
                  <th className="px-3 py-2">Mean Speed ({units.speed})</th>
                  <th className="px-3 py-2">Confinement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {filteredSummaries.map((t) => (
                  <tr key={t.track_id} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 text-purple-300 font-semibold">T{t.track_id}</td>
                    <td className="px-3 py-2 text-slate-200">
                      {t.start_frame}→{t.end_frame} ({t.observed_frames}/{t.missing_frames})
                    </td>
                    <td className="px-3 py-2 text-cyan-300">
                      {t.total_distance_um !== null
                        ? t.total_distance_um.toFixed(2)
                        : t.total_distance_px.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-slate-200">
                      {t.net_displacement_um !== null
                        ? t.net_displacement_um.toFixed(2)
                        : t.net_displacement_px.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-emerald-300">
                      {t.mean_speed_um_per_s !== null
                        ? t.mean_speed_um_per_s.toFixed(4)
                        : t.mean_speed_px_per_frame.toFixed(3)}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{t.confinement_ratio.toFixed(3)}</td>
                  </tr>
                ))}
                {filteredSummaries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500 font-sans">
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
