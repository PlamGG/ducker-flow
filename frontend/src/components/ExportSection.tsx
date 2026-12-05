"use client";

import { useState } from "react";
import type { PipelineRunResponse, StepConfig } from "@/types/duckerflow";

interface ExportSectionProps {
  viewMode: "simple" | "dev";
  onSwitchToDev: () => void;
  result: PipelineRunResponse | null;
  inputText: string;
  steps: StepConfig[];
}

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "https://ducker-flow-api.vercel.app"
).replace(/\/$/, "");

export default function ExportSection({
  viewMode,
  onSwitchToDev,
  result,
  inputText,
  steps,
}: ExportSectionProps) {
  const [exportFormat, setExportFormat] = useState<
    "json" | "curl" | "python" | "yaml"
  >("json");
  const [vdbTarget, setVdbTarget] = useState<"chroma" | "qdrant">("chroma");
  const [copied, setCopied] = useState(false);

  const maskedCount = result?.extracted.pii.length ?? 0;
  const addressCount = result
    ? Object.values(result.extracted.address).filter(Boolean).length
    : 0;
  const datetimeCount = result?.extracted.datetime.length ?? 0;
  const skuAttrs =
    (result?.extracted.sku?.attributes as Record<string, unknown[]> | undefined) ?? {};
  const skuCount = Object.values(skuAttrs).filter(
    (v) => Array.isArray(v) && v.length > 0
  ).length;
  const entitiesCount = maskedCount + addressCount + datetimeCount + skuCount;

  const activeNodeIds = steps
    .filter((s) => s.enabled)
    .map((s) => s.node);

  const codeBoxTitle =
    exportFormat === "curl"
      ? "duckerflow.sh (cURL)"
      : exportFormat === "python"
        ? "run_pipeline.py (Python)"
        : exportFormat === "yaml"
          ? "pipeline.yaml"
          : "response.json";

  const jsonString = result ? JSON.stringify(result, null, 2) : "{}";

  const codeContent =
    exportFormat === "curl"
      ? `curl -X POST ${API_BASE_URL}/v1/pipeline/run \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ steps, input_text: inputText }).replace(/'/g, "'\\''")}'`
      : exportFormat === "python"
        ? `import requests\n\nresp = requests.post(\n    "${API_BASE_URL}/v1/pipeline/run",\n    json=${JSON.stringify({ steps, input_text: inputText }, null, 4)}\n)\nprint(resp.json()["final_text"])`
        : exportFormat === "yaml"
          ? `name: duckerflow-thai-rag\nversion: 1.0\nnodes:\n${activeNodeIds.map((id) => `  - id: ${id}\n    enabled: true`).join("\n")}`
          : jsonString;

  const vdbSnippet =
    vdbTarget === "chroma"
      ? `collection.add(\n  ids=["${result?.request_id ?? "doc_001"}"],\n  documents=[result["final_text"]],\n  metadatas=[{"extracted": ${entitiesCount}}]\n)`
      : `client.upsert(\n  collection_name="duckerflow_docs",\n  points=[PointStruct(id=1, vector=vec, payload={"text": result["final_text"]})]\n)`;

  const handleCopyJson = async () => {
    setExportFormat("json");
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <section
      aria-label="Zone 3: Output & Export"
      className="flex flex-col gap-3 border-b border-[#E7E5EF] pb-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[16px] leading-6 font-semibold tracking-[-0.1px] text-[#1F1B2E]">
            ผลลัพธ์ &amp; การส่งออก
          </h2>
          <p className="text-[12px] leading-[18px] text-[#6B6880]">
            ส่งต่อเข้า Embedding / Vector DB ของคุณ
          </p>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          {viewMode === "simple" ? (
            <button
              type="button"
              onClick={() => {
                setExportFormat("json");
                onSwitchToDev();
              }}
              className="cursor-pointer text-[11px] font-semibold text-[#4C1D95] underline"
            >
              ดู JSON →
            </button>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#E7E5EF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1F1B2E] transition-colors hover:border-[#9333EA]"
                >
                  <svg
                    className="h-[15px] w-[15px]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>{copied ? "Copied!" : "Copy JSON"}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExportFormat((f) => (f === "curl" ? "json" : "curl"))
                  }
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    exportFormat === "curl"
                      ? "border-[#9333EA] bg-[#9333EA] text-white"
                      : "border-[#E9D5FF] bg-[#F3E8FF] text-[#4C1D95] hover:bg-[#E9D5FF]"
                  }`}
                >
                  <svg
                    className="h-[15px] w-[15px]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <polyline points="4 17 10 11 4 5" />
                    <line x1="12" y1="19" x2="20" y2="19" />
                  </svg>
                  <span>Export cURL</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExportFormat((f) => (f === "python" ? "json" : "python"))
                  }
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    exportFormat === "python"
                      ? "border-[#9333EA] bg-[#9333EA] text-white"
                      : "border-[#E7E5EF] bg-white text-[#1F1B2E] hover:border-[#9333EA]"
                  }`}
                >
                  <span>Export Python</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExportFormat((f) => (f === "yaml" ? "json" : "yaml"))
                  }
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    exportFormat === "yaml"
                      ? "border-[#9333EA] bg-[#9333EA] text-white"
                      : "border-[#E7E5EF] bg-white text-[#1F1B2E] hover:border-[#9333EA]"
                  }`}
                >
                  <span>Export pipeline.yaml</span>
                </button>
              </div>

              <p className="text-[12px] text-[#6B6880]">
                รันเองบนเครื่องคุณด้วย Docker — ดูวิธีใน{" "}
                <a
                  href="https://github.com/PlamGG/ducker-flow#readme"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#4C1D95] underline"
                >
                  README
                </a>
              </p>
            </>
          )}
        </div>
      </div>

      {viewMode === "simple" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex flex-col gap-1 rounded-xl border border-[#E7E5EF] bg-white p-3">
            <span className="text-[11px] font-medium text-[#6B6880]">
              จุดที่ปกปิด
            </span>
            <span className="text-[22px] leading-[30px] font-bold tracking-[-0.3px] text-[#4C1D95] tabular-nums">
              {maskedCount} จุด
            </span>
            <span className="text-[12px] text-[#6B6880]">
              ชื่อ, เลขบัตร, เบอร์โทร, อีเมล
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-xl border border-[#E7E5EF] bg-white p-3">
            <span className="text-[11px] font-medium text-[#6B6880]">
              รายการที่พบ
            </span>
            <span className="text-[22px] leading-[30px] font-bold tracking-[-0.3px] text-[#1F1B2E] tabular-nums">
              {entitiesCount} รายการ
            </span>
            <span className="text-[12px] text-[#6B6880]">
              ที่อยู่, วันที่ และ PII
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-xl border border-dashed border-[#9CA3AF] bg-[#FAFAFC] p-3">
            <span className="text-[11px] font-medium text-[#6B6880]">
              สถานะการหั่นชิ้น
            </span>
            <span className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
              {result && result.chunks.length > 0
                ? `หั่นแล้ว ${result.chunks.length} ชิ้นพร้อมใช้`
                : "ยังไม่ได้เปิดใช้โหนดหั่นชิ้น"}
            </span>
            <span className="text-[12px] text-[#6B6880]">
              {result && result.chunks.length > 0
                ? "DuckerChunk (Rule-based CPU-only)"
                : "ลากก้อน DuckerChunk ลงท้ายท่อเพื่อหั่นชิ้น"}
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0 overflow-x-auto rounded-lg border border-[#E7E5EF] bg-[#1E1B2E] p-3 text-[#F8FAFC]">
            <div className="mb-1.5 flex items-center justify-between border-b border-[#9CA3AF]/40 pb-1.5">
              <span className="font-mono text-[11px] text-[#E9D5FF]">
                {codeBoxTitle}
              </span>
              <span className="font-mono text-[11px] text-[#E4E4E7]">
                UTF-8 · application/json
              </span>
            </div>
            <pre className="font-mono-thai thai-wrap text-[13px] leading-relaxed whitespace-pre-wrap">
              {codeContent}
            </pre>
          </div>

          <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-[#E7E5EF] bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
                ตัวอย่างโค้ด Vector DB
              </h3>
              <div className="inline-flex rounded border border-[#E7E5EF] bg-[#F4F4F5] p-0.5">
                <button
                  type="button"
                  onClick={() => setVdbTarget("chroma")}
                  className={`cursor-pointer rounded-sm px-2 py-0.5 font-mono text-[11px] ${
                    vdbTarget === "chroma"
                      ? "bg-white font-semibold text-[#4C1D95]"
                      : "text-[#6B6880]"
                  }`}
                >
                  Chroma
                </button>
                <button
                  type="button"
                  onClick={() => setVdbTarget("qdrant")}
                  className={`cursor-pointer rounded-sm px-2 py-0.5 font-mono text-[11px] ${
                    vdbTarget === "qdrant"
                      ? "bg-white font-semibold text-[#4C1D95]"
                      : "text-[#6B6880]"
                  }`}
                >
                  Qdrant
                </button>
              </div>
            </div>

            <p className="text-[12px] text-[#6B6880]">
              {vdbTarget === "chroma" ? (
                <>
                  ส่ง <code className="font-mono text-[11px]">final_text</code>{" "}
                  เข้า Chroma พร้อม metadata
                </>
              ) : (
                <>
                  Upsert เวกเตอร์เข้า Qdrant พร้อม payload{" "}
                  <code className="font-mono text-[11px]">final_text</code>
                </>
              )}
            </p>

            <pre className="font-mono-thai thai-wrap overflow-x-auto rounded bg-[#1E1B2E] p-3 text-[11px] leading-relaxed text-[#F8FAFC]">
              {vdbSnippet}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
