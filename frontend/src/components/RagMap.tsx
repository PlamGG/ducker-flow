"use client";

import type { NodeInfo, RagStage } from "@/types/duckerflow";

interface RagMapProps {
  nodes: NodeInfo[];
  activeStages: Set<RagStage>;
}

const STAGES: Array<{ id: RagStage; label: string; desc: string }> = [
  { id: "ingest", label: "Ingest", desc: "OCR Restore" },
  { id: "protect", label: "Protect", desc: "PDPA Mask" },
  { id: "structure", label: "Structure", desc: "Address / Time / SKU" },
  { id: "chunk", label: "Chunk", desc: "Clause Chunker" },
  { id: "query", label: "Query", desc: "Query Prep" },
];

export default function RagMap({ nodes, activeStages }: RagMapProps) {
  const readyStages = new Set(
    nodes.filter((n) => n.status === "ready").map((n) => n.rag_stage)
  );

  return (
    <section className="rounded-xl border border-white/10 bg-[#12121A] p-4 shadow-lg shadow-black/20">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#FAFAFA]">
            RAG Data Preparation Map
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            DuckerFlow คือ{" "}
            <span className="font-medium text-purple-300">
              ชั้นเตรียมข้อมูลก่อนเข้า RAG
            </span>{" "}
            (จบที่ Chunks + JSON มาตรฐาน)
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-purple-500 shadow-[0_0_8px_#A855F7]" />
            Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-dashed border-zinc-500" />
            Coming soon
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="rounded-lg border border-white/10 bg-zinc-900/70 px-3 py-2 text-center text-xs text-[#A1A1AA]">
          <div className="font-medium text-zinc-300">Raw Docs / OCR</div>
          <div className="text-[10px] text-zinc-500">ไม่ได้โฮสต์ในเดโม</div>
        </div>

        <span className="hidden text-zinc-600 lg:inline">→</span>

        <div className="flex-1 rounded-xl border border-purple-500/30 bg-purple-950/20 p-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {STAGES.map((stage) => {
              const isReady = readyStages.has(stage.id);
              const isActive = activeStages.has(stage.id);
              return (
                <div
                  key={stage.id}
                  className={`rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive
                      ? "border border-purple-400/70 bg-purple-600/25 text-white shadow-[0_0_14px_rgba(139,92,246,0.25)]"
                      : isReady
                        ? "border border-white/10 bg-zinc-900/90 text-zinc-200"
                        : "border border-dashed border-white/10 bg-zinc-950/60 text-zinc-500"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-semibold">
                    <span>{stage.label}</span>
                    {!isReady && (
                      <span className="rounded bg-white/5 px-1 py-0.5 text-[9px] font-normal text-zinc-400">
                        Soon
                      </span>
                    )}
                  </div>
                  <div
                    className={`mt-0.5 text-[10px] ${
                      isActive ? "text-purple-200" : "text-[#A1A1AA]"
                    }`}
                  >
                    {stage.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <span className="hidden text-zinc-600 lg:inline">→</span>

        <div className="rounded-lg border border-white/10 bg-zinc-900/70 px-3 py-2 text-center text-xs text-[#A1A1AA]">
          <div className="font-medium text-zinc-300">Vector DB → LLM</div>
          <div className="text-[10px] text-zinc-500">ไม่ได้โฮสต์ในเดโม</div>
        </div>
      </div>
    </section>
  );
}
