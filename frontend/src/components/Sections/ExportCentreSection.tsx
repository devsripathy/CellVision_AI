import React from "react";
import { Download } from "lucide-react";
import { getExportUrl } from "../../services/api";
import type { AnalysisSessionData } from "../../types/cellvision";
import { ReproducibilityCard } from "../UI/ReproducibilityCard";

interface ExportCentreSectionProps {
  session: AnalysisSessionData;
}

export const ExportCentreSection: React.FC<ExportCentreSectionProps> = ({ session }) => {
  return (
    <div className="space-y-6">
      <div className="sci-panel p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <Download className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
            Export Results &amp; Reproducible Experiment Reports
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Download machine-readable CSV tables and full JSON experiment logs for session{" "}
            <span className="font-mono font-semibold" style={{ color: "var(--accent-text)" }}>
              {session.session_id}
            </span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              kind: "detections.csv" as const,
              title: "Object Detections (CSV)",
              desc: `${session.total_detections} per-object rows (centroids, area, bbox, raw intensity, shape descriptors)`,
            },
            {
              kind: "tracks.csv" as const,
              title: "Trajectory Points (CSV)",
              desc: `${session.track_points.length} frame-level linked coordinates, step displacements & speeds`,
            },
            {
              kind: "track_summaries.csv" as const,
              title: "Track Summaries (CSV)",
              desc: `${session.track_summaries.length} track-level totals, mean speed, confinement ratio & bridged gaps`,
            },
            {
              kind: "report.json" as const,
              title: "Complete Pipeline Report (JSON)",
              desc: "Full dataset metadata, preprocessing/segmentation/tracking parameters, MSD & summary metrics",
            },
          ].map((exp) => (
            <a
              key={exp.kind}
              href={getExportUrl(session.session_id, exp.kind)}
              download
              className="sci-panel-muted p-4 hover:border-[var(--accent-primary)] transition flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold flex items-center justify-between" style={{ color: "var(--accent-text)" }}>
                  <span>{exp.title}</span>
                  <Download className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] mt-1.5 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {exp.desc}
                </p>
              </div>
              <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                {exp.kind}
              </span>
            </a>
          ))}
        </div>
      </div>

      <ReproducibilityCard session={session} />
    </div>
  );
};
