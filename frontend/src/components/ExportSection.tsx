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
  const curlCommand = `curl -X POST https://ducker-flow-api.vercel.app/v1/pipeline/run \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify({ input_text: inputText, steps }).replace(/'/g, "'\\''")}'`;

  const copyText = async (text: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 1800);
  };

  return (
    <section
      aria-label="Output and Export"
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">
            Output &amp; Export
          </h2>
          <p className="text-xs text-gray-500">
            ส่งต่อ{" "}
            <code className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-purple-700">
              final_text
            </code>{" "}
            /{" "}
            <code className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-purple-700">
              chunks
            </code>{" "}
            เข้า Embedding หรือ Vector DB ของคุณ (Chroma / Qdrant)
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => copyText(jsonString, setCopiedJson)}
            className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors duration-150 hover:border-purple-300 hover:bg-purple-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"
          >
            {copiedJson ? "Copied!" : "Copy JSON"}
          </button>
          <button
            type="button"
            onClick={() => copyText(curlCommand, setCopiedCurl)}
            className="cursor-pointer rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"
          >
            {copiedCurl ? "Copied!" : "Export cURL"}
          </button>
        </div>
      </div>

      <pre className="max-h-72 overflow-auto rounded-xl bg-gray-900 p-3.5 font-mono text-xs leading-relaxed text-gray-100">
        {jsonString}
      </pre>
    </section>
  );
}
