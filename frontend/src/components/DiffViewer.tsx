"use client";

interface DiffViewerProps {
  rawText: string;
  finalText: string;
}

export default function DiffViewer({ rawText, finalText }: DiffViewerProps) {
  const parts = finalText.split(/(\[[A-Z_]+\])/g);
  const maskedCount = parts.filter((p) => /^\[[A-Z_]+\]$/.test(p)).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>เปรียบเทียบข้อความก่อนและหลังผ่านท่อ</span>
        <span className="rounded-md border border-purple-200 bg-purple-100/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-purple-700">
          {maskedCount} masked
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
          <div className="mb-1.5 text-xs font-semibold text-gray-500">
            Before (Raw Input)
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800">
            {rawText || "-"}
          </p>
        </div>
        <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3.5">
          <div className="mb-1.5 text-xs font-semibold text-purple-700">
            After (Pipeline Output)
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900">
            {parts.map((part, idx) =>
              /^\[[A-Z_]+\]$/.test(part) ? (
                <mark
                  key={idx}
                  className="mx-0.5 rounded border border-purple-300 bg-purple-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-purple-800"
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
    </div>
  );
}
