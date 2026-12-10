import React from "react";
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Cpu, Database, Layers, Microscope } from "lucide-react";
import type { AnalysisSessionData, ExperimentMode } from "../../types/cellvision";
import { ReproducibilityCard } from "../UI/ReproducibilityCard";
import { TermTooltip } from "../UI/TermTooltip";

interface OverviewSectionProps {
  session: AnalysisSessionData;
  mode: ExperimentMode;
  onNavigate: (tab: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({ session, mode, onNavigate }) => {
  const { metadata, analysis, runtime_ms } = session;
  const { summary, units } = analysis;

  return (
    <div className="space-y-6">
      {/* Editorial Research Framing Header */}
      <div className="sci-panel p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2.5">
            <div
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium border"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent-border)",
                color: "var(--accent-text)",
              }}
            >
              <Microscope className="h-3.5 w-3.5" />
              Computational Microscopy Workbench · {mode === "guided" ? "Guided Learning Mode" : "Advanced Research Mode"}
            </div>
            <h2 className="font-serif-research text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
              CellVision AI — Automated Fluorescence Object Segmentation, Tracking &amp; Quantitative Dynamics
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              <span className="font-semibold" style={{ color: "var(--text-primary)" }}>Core Scientific Question:</span>{" "}
              <em>
                &ldquo;How reliably can classical computational microscopy algorithms identify, segment, track, and quantify
                dynamic fluorescent structures across time-lapse stacks without overfitting or distorting raw photometry?&rdquo;
              </em>
            </p>
          </div>

          <div className="sci-panel-muted px-4 py-3 text-xs min-w-[210px] space-y-1">
            <div style={{ color: "var(--text-muted)" }}>Active Session</div>
            <div className="font-mono font-semibold" style={{ color: "var(--accent-text)" }}>
              {session.session_id}
            </div>
            <div style={{ color: "var(--text-secondary)" }}>
              Runtime: <span className="font-mono font-medium" style={{ color: "var(--text-primary)" }}>{runtime_ms.toFixed(1)} ms</span>
            </div>
            <div className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              Units: {units.spatial} · {units.temporal}
            </div>
          </div>
        </div>

        {/* Scientific Integrity Notice */}
        <div
          className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--status-warning-bg)",
            borderColor: "var(--status-warning-border)",
            color: "var(--status-warning-text)",
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong>Scientific Boundary &amp; Data Provenance:</strong>{" "}
            {metadata.is_synthetic
              ? "The active stack is a synthetic/simulated fluorescence benchmark designed for reproducible algorithm verification — not wet-lab biological tissue."
              : "The active stack is a public Cell Tracking Challenge or user-supplied microscopy sequence. CellVision AI is a transparent research & teaching instrument, not a clinical diagnostic device."}
            {" "}All intensity descriptors are measured on un-stretched single-channel raw pixels rather than display LUTs.
          </div>
        </div>
      </div>

      {/* Live Session Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sci-panel p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Database className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
            Frames &amp; Geometry
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
            {metadata.num_frames} <span className="text-xs font-normal" style={{ color: "var(--text-muted)" }}>frames</span>
          </div>
          <div className="mt-1 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
            {metadata.width} × {metadata.height} px · {metadata.dtype}
          </div>
        </div>

        <div className="sci-panel p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Layers className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
            Detected Objects
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
            {summary.total_detections}
          </div>
          <div className="mt-1 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
            {summary.mean_objects_per_frame.toFixed(1)} obj/frame · {summary.mean_object_area_px.toFixed(1)} px² mean area
          </div>
        </div>

        <div className="sci-panel p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Activity className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
            Linked Trajectories
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
            {summary.total_tracks} <span className="text-xs font-normal" style={{ color: "var(--text-muted)" }}>tracks</span>
          </div>
          <div className="mt-1 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
            {summary.mean_track_speed_px_per_frame.toFixed(2)} {units.speed} · {summary.gap_events_bridged} gaps bridged
          </div>
        </div>

        <div className="sci-panel p-4">
          <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Cpu className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
            <TermTooltip
              term="Raw Mean Signal"
              explanation="Average pixel intensity measured strictly on the unmodified raw image channel inside segmented foreground masks."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
            {summary.mean_fluorescence_intensity.toFixed(1)}
          </div>
          <div className="mt-1 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
            GT Masks: {metadata.has_ground_truth_masks ? "Attached" : "Unavailable"}
          </div>
        </div>
      </div>

      {/* Modular Scientific Workflow */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Workbench Pipeline Stages
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Step through data inspection, signal preprocessing, segmentation, object tracking, and formal validation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("datasets")}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            Inspect Dataset Catalog
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              tab: "datasets",
              step: "Stage 1 · Workspace",
              title: "Dataset Explorer & Preview",
              desc: `${metadata.source_name} (${metadata.axis_interpretation})`,
              status: "Loaded",
            },
            {
              tab: "viewer",
              step: "Stage 2 · Workspace",
              title: "Image Viewer & Histogram",
              desc: `${metadata.num_frames} frames · LUT & noise diagnostics`,
              status: "Ready",
            },
            {
              tab: "preprocessing",
              step: "Stage 3 · Analysis",
              title: "Preprocessing Playground",
              desc: `BG: ${session.config.preprocessing.background_method} · σ=${session.config.preprocessing.gaussian_sigma} · Norm: ${session.config.preprocessing.normalization}`,
              status: "Active",
            },
            {
              tab: "segmentation",
              step: "Stage 4 · Analysis",
              title: "Segmentation Playground",
              desc: `Method: ${session.config.segmentation.method} · Min area: ${session.config.segmentation.min_object_area} px²`,
              status: "Active",
            },
            {
              tab: "detections",
              step: "Stage 5 · Analysis",
              title: "Object Detection & Descriptors",
              desc: `${summary.total_detections} objects quantified on raw signal`,
              status: "CSV Ready",
            },
            {
              tab: "tracking",
              step: "Stage 6 · Analysis",
              title: "Tracking & Quantitative Analysis",
              desc: `${session.config.tracking.method} · ${summary.total_tracks} linked tracks`,
              status: `${summary.total_tracks} Tracks`,
            },
            {
              tab: "validation",
              step: "Stage 7 · Research",
              title: "CTC Validation & Audits",
              desc: "Frame-level TP/FP/FN mask verification + official py-ctcmetrics (DET, SEG, TRA)",
              status: metadata.has_ground_truth_masks ? "GT Ready" : "Verify CTC",
            },
            {
              tab: "benchmarks",
              step: "Stage 8 · Research",
              title: "Multi-Method Benchmark Comparison",
              desc: "Compare Global Otsu, Adaptive, and Watershed across IoU, Dice, F1, MOTA & speed",
              status: "Compare",
            },
            {
              tab: "learning",
              step: "Stage 9 · Research",
              title: "Methodology & Learning Resources",
              desc: "Interactive equations, failure cases & live diagrams for 11 microscopy concepts",
              status: "11 Topics",
            },
          ].map((card) => (
            <button
              key={card.tab}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="text-left rounded-lg border p-3.5 transition hover:border-[var(--accent-primary)]"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                  {card.step}
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium border"
                  style={{
                    backgroundColor: "var(--status-success-bg)",
                    borderColor: "var(--status-success-border)",
                    color: "var(--status-success-text)",
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {card.status}
                </span>
              </div>
              <div className="mt-1 text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {card.title}
              </div>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {card.desc}
              </p>
            </button>
          ))}
        </div>
      </div>

      <ReproducibilityCard session={session} compact />
    </div>
  );
};
