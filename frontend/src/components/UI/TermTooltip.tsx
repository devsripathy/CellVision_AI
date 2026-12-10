import React from "react";
import { HelpCircle } from "lucide-react";

interface TermTooltipProps {
  term: string;
  explanation: string;
}

export const TermTooltip: React.FC<TermTooltipProps> = ({ term, explanation }) => {
  return (
    <span className="group relative inline-flex items-center gap-1 cursor-help border-b border-dotted" style={{ borderColor: "var(--border-strong)" }}>
      <span>{term}</span>
      <HelpCircle className="h-3 w-3 shrink-0" style={{ color: "var(--text-muted)" }} />
      <span
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-40 w-64 rounded-lg p-2.5 text-[11px] leading-snug shadow-lg border"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          color: "var(--text-primary)",
        }}
      >
        <span className="font-semibold block mb-0.5">{term}</span>
        <span style={{ color: "var(--text-secondary)" }}>{explanation}</span>
      </span>
    </span>
  );
};
