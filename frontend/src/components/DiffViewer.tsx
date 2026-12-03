"use client";

import type { RagStage } from "@/types/duckerflow";

interface DiffViewerProps {
  rawText: string;
  finalText: string;
}

const TAG_STAGE_MAP: Record<string, RagStage> = {
  "[NAME]": "protect",
  "[THAI_ID]": "protect",
  "[PHONE]": "protect",
  "[EMAIL]": "protect",
  "[ADDRESS]": "structure",
  "[DATE]": "structure",
};

const TAG_PILL_STYLE: Record<RagStage, string> = {
  ingest: "bg-[#F4F4F5] border-[#64748B] text-[#1F1B2E]",
  protect: "bg-[#F3E8FF] border-[#E9D5FF] text-[#4C1D95]",
  structure: "bg-[#E0F2FE] border-[#0EA5E9] text-[#0369A1]",
  chunk: "bg-[#FCE7F3] border-[#EC4899] text-[#BE185D]",
  query: "bg-[#EEF2FF] border-[#6366F1] text-[#4338CA]",
};

export default function DiffViewer({ rawText, finalText }: DiffViewerProps) {
  const parts = finalText.split(/(\[[A-Z0-9_]+\])/g);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-1 border-l-2 border-[#E7E5EF] py-1 pl-3">
        <span className="text-[11px] font-medium text-[#6B6880]">
          ก่อน (Original)
        </span>
        <p className="font-mono-thai whitespace-pre-wrap text-[14px] leading-relaxed text-[#1F1B2E]">
          {rawText || "-"}
        </p>
      </div>

      <div className="flex flex-col gap-1 border-l-2 border-[#9333EA] bg-[#F3E8FF]/40 py-1 pl-3">
        <span className="text-[11px] font-semibold text-[#4C1D95]">
          หลัง (Sanitized)
        </span>
        <p className="font-mono-thai whitespace-pre-wrap text-[14px] leading-relaxed text-[#1F1B2E]">
          {parts.map((part, idx) => {
            if (/^\[[A-Z0-9_]+\]$/.test(part)) {
              const stage = TAG_STAGE_MAP[part] ?? "protect";
              return (
                <span
                  key={idx}
                  className={`mx-0.5 inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${TAG_PILL_STYLE[stage]}`}
                >
                  {part}
                </span>
              );
            }
            return <span key={idx}>{part}</span>;
          })}
        </p>
      </div>
    </div>
  );
}
