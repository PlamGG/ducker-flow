"use client";

import { useState } from "react";
import type { PipelineRunResponse, StepConfig } from "@/types/duckerflow";

interface ExportSectionProps {
  result: PipelineRunResponse | null;
  inputText: string;
  steps: StepConfig[];
}

export default function ExportSection({
  result,
  inputText,
  steps,
}: ExportSectionProps) {
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const jsonString = result ? JSON.stringify(result, null, 2) : "{}";
  const curlCommand = `curl -X POST http://127.0.0.1:7860/v1/pipeline/run \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify({ input_text: inputText, steps }).replace(/'/g, "'\\''")}'`;

  const copyText = async (text: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 1800);
  };

  return (
    <section className="rounded-xl border border-white/10 bg-[#12121A] p-4 shadow-lg shadow-black/20">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#FAFAFA]">
            ผลลัพธ์นี้ไปต่อที่ไหน (Output &amp; Export)
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            ส่งต่อ{" "}
            <code className="rounded bg-white/5 px-1 font-mono text-purple-300">
              final_text
            </code>{" "}
            /{" "}
            <code className="rounded bg-white/5 px-1 font-mono text-purple-300">
              chunks
            </code>{" "}
            เข้า Embedding / Vector DB ของคุณ (เช่น Chroma หรือ Qdrant)
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => copyText(jsonString, setCopiedJson)}
            className="rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-purple-500/40 hover:bg-zinc-800"
          >
            {copiedJson ? "Copied!" : "Copy JSON"}
          </button>
          <button
            type="button"
            onClick={() => copyText(curlCommand, setCopiedCurl)}
            className="rounded-lg border border-purple-500/40 bg-purple-600/20 px-3 py-1.5 text-xs font-medium text-purple-200 transition hover:bg-purple-600/30"
          >
            {copiedCurl ? "Copied!" : "Export cURL"}
          </button>
        </div>
      </div>

      <pre className="max-h-72 overflow-auto rounded-lg border border-white/10 bg-[#09090B] p-3 font-mono text-xs leading-relaxed text-zinc-200">
        {jsonString}
      </pre>
    </section>
  );
}
