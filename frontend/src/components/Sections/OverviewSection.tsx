import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Cpu, Database, Layers, Microscope } from "lucide-react";
import type { AnalysisSessionData } from "../../types/cellvision";

interface OverviewSectionProps {
  session: AnalysisSessionData;
  onNavigate: (tab: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({ session, onNavigate }) => {
  const { metadata, analysis, runtime_ms } = session;
  const { summary, units } = analysis;

  return (
    <div className="space-y-6">
      {/* Research Framing Banner */}
      <div className="rounded-xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 px-3 py-1 text-xs font-medium text-cyan-300 mb-3">
              <Microscope className="h-3.5 w-3.5" />
              Computational Microscopy Research Prototype
            </div>
            <h2 className="text-xl font-bold text-white">
              CellVision AI — Automated Fluorescence Object Segmentation, Tracking &amp; Dynamics
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              <span className="font-semibold text-cyan-300">Research Question:</span>{" "}
              <em>
                &ldquo;Can computational image-processing and computer-vision techniques automatically
                identify, track and quantify fluorescent structures in time-lapse microscopy images?&rdquo;
              </em>
            </p>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-xs">
            <div className="text-slate-400">Active Session</div>
            <div className="font-mono text-cyan-300 font-semibold mt-0.5">{session.session_id}</div>
            <div className="text-slate-400 mt-1">
              Pipeline Runtime: <span className="font-mono text-emerald-300">{runtime_ms.toFixed(1)} ms</span>
            </div>
          </div>
        </div>

        {/* Scientific Integrity Notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Scientific Integrity Notice:</strong>{" "}
            {metadata.is_synthetic
              ? "The active dataset is a computational/synthetic fluorescence benchmark used for algorithm verification — not wet-lab biological experimental data."
              : "The active dataset is a public microscopy benchmark or user-supplied image stack. CellVision AI is an educational research prototype, not a clinical or diagnostic tool."}
            {" "}Spatial units: <span className="font-mono font-semibold">{units.spatial}</span> · Temporal units:{" "}
            <span className="font-mono font-semibold">{units.temporal}</span>.
          </div>
        </div>
      </div>

      {/* Live Session KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            Frames &amp; Resolution
          </div>
          <div className="mt-2 font-mono text-xl font-bold text-white">
            {metadata.num_frames} <span className="text-xs font-normal text-slate-400">frames</span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {metadata.width} × {metadata.height} px ({metadata.dtype})
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            Detected Objects
          </div>
          <div className="mt-2 font-mono text-xl font-bold text-white">
            {summary.total_detections}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {summary.mean_objects_per_frame.toFixed(1)} obj/frame · {summary.mean_object_area_px.toFixed(1)} px² avg
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-purple-400" />
            Linked Trajectories
          </div>
          <div className="mt-2 font-mono text-xl font-bold text-white">
            {summary.total_tracks} <span className="text-xs font-normal text-slate-400">tracks</span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {summary.mean_track_speed_px_per_frame.toFixed(2)} px/frame · {summary.gap_events_bridged} gaps bridged
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-amber-400" />
            Mean Raw Intensity
          </div>
          <div className="mt-2 font-mono text-xl font-bold text-white">
            {summary.mean_fluorescence_intensity.toFixed(1)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            GT Masks: {metadata.has_ground_truth_masks ? "Available" : "Unavailable"}
          </div>
        </div>
      </div>

      {/* Pipeline Workflow Architecture */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="text-sm font-semibold text-slate-100 mb-3">
          Modular Scientific Pipeline (Click any stage to inspect)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              tab: "datasets",
              title: "Module A: Image Ingestion",
              desc: `${metadata.axis_interpretation}`,
              status: "Validated",
            },
            {
              tab: "preprocessing",
              title: "Module B: Preprocessing & Denoising",
              desc: `BG: ${session.config.preprocessing.background_method} · σ=${session.config.preprocessing.gaussian_sigma} · Norm: ${session.config.preprocessing.normalization}`,
              status: "Active",
            },
            {
              tab: "segmentation",
              title: "Module C: Segmentation",
              desc: `Method: ${session.config.segmentation.method} · Min area: ${session.config.segmentation.min_object_area} px²`,
              status: "Active",
            },
            {
              tab: "detections",
              title: "Module D: Object Measurement",
              desc: `${summary.total_detections} objects quantified on un-stretched raw frames`,
              status: "CSV Ready",
            },
            {
              tab: "tracking",
              title: "Module E: Multi-Frame Tracking",
              desc: `Engine: ${session.config.tracking.method} · Search: ${session.config.tracking.search_range_px} px · Memory: ${session.config.tracking.memory_frames}`,
              status: `${summary.total_tracks} Tracks`,
            },
            {
              tab: "validation",
              title: "Module F & Research Validation",
              desc: metadata.has_ground_truth_masks
                ? "Ground truth attached — run IoU/Dice/F1/MOTA benchmark"
                : "No ground truth attached — runtime & comparative stability metrics",
              status: metadata.has_ground_truth_masks ? "GT Ready" : "No GT",
            },
          ].map((card) => (
            <button
              key={card.tab}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="text-left rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 hover:border-cyan-500/50 hover:bg-slate-900 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-cyan-300">{card.title}</span>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  {card.status}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{card.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
