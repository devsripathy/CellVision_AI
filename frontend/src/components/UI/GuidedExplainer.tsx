import React from "react";
import { BookOpen } from "lucide-react";

interface GuidedExplainerProps {
  title: string;
  problemSolved: string;
  algorithmLogic: string;
  parameterEffects?: string;
  howToRead?: string;
  limitations?: string;
}

export const GuidedExplainer: React.FC<GuidedExplainerProps> = ({
  title,
  problemSolved,
  algorithmLogic,
  parameterEffects,
  howToRead,
  limitations,
}) => {
  return (
    <div
      className="rounded-xl p-4 space-y-2.5 border"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--accent-border)",
      }}
    >
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 shrink-0" style={{ color: "var(--accent-primary)" }} />
        <h4 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--accent-text)" }}>
          Guided Method Notes · {title}
        </h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs leading-relaxed" style={{ color: "var(--text-primary)" }}>
        <div>
          <span className="font-semibold">What problem it solves: </span>
          <span style={{ color: "var(--text-secondary)" }}>{problemSolved}</span>
        </div>
        <div>
          <span className="font-semibold">How it works: </span>
          <span style={{ color: "var(--text-secondary)" }}>{algorithmLogic}</span>
        </div>
        {parameterEffects && (
          <div>
            <span className="font-semibold">Parameter effects: </span>
            <span style={{ color: "var(--text-secondary)" }}>{parameterEffects}</span>
          </div>
        )}
        {howToRead && (
          <div>
            <span className="font-semibold">How to read results: </span>
            <span style={{ color: "var(--text-secondary)" }}>{howToRead}</span>
          </div>
        )}
      </div>
      {limitations && (
        <p className="text-[11px] pt-1 border-t" style={{ borderColor: "var(--accent-border)", color: "var(--text-secondary)" }}>
          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>Assumptions &amp; failure modes: </span>
          {limitations}
        </p>
      )}
    </div>
  );
};
