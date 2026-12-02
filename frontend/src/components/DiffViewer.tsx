"use client";

interface DiffViewerProps {
  rawText: string;
  finalText: string;
}

export default function DiffViewer({ rawText, finalText }: DiffViewerProps) {
  const parts = finalText.split(/(\[[A-Z_]+\])/g);

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-lg border border-white/10 bg-zinc-950/70 p-3">
        <div className="mb-1.5 text-xs font-semibold text-[#A1A1AA]">
          Before (Raw Input)
        </div>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
          {rawText || "-"}
        </p>
      </div>
      <div className="rounded-lg border border-purple-500/30 bg-purple-950/15 p-3">
        <div className="mb-1.5 text-xs font-semibold text-purple-300">
          After (Pipeline Output)
        </div>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#FAFAFA]">
          {parts.map((part, idx) =>
            /^\[[A-Z_]+\]$/.test(part) ? (
              <mark
                key={idx}
                className="mx-0.5 rounded border border-purple-400/40 bg-purple-500/25 px-1.5 py-0.5 font-mono text-xs font-semibold text-purple-200"
              >
                {part}
              </mark>
            ) : (
              <span key={idx}>{part}</span>
            )
          )}
        </p>
      </div>
    </div>
  );
}
