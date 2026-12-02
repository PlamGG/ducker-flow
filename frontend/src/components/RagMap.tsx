"use client";

import type { NodeInfo, RagStage } from "@/types/duckerflow";

interface RagMapProps {
  nodes: NodeInfo[];
  activeStages: Set<RagStage>;
  onToggleStage?: (stage: RagStage) => void;
}

const INGEST_STAGES: Array<{ id: RagStage; label: string; desc: string }> = [
  { id: "ingest", label: "Ingest", desc: "OCR Restore" },
  { id: "protect", label: "Protect", desc: "PDPA Mask" },
  { id: "structure", label: "Structure", desc: "Address · Time" },
  { id: "chunk", label: "Chunk", desc: "Clause Split" },
];

function RailConnector({ active }: { active: boolean }) {
  return (
    <div className="hidden items-center lg:flex" aria-hidden="true">
      <div
        className={`h-0.5 w-4 transition-colors ${
          active ? "bg-purple-600" : "border-t-2 border-dashed border-gray-300"
        }`}
      />
      <svg
        className={`-ml-1 h-3 w-3 ${active ? "text-purple-600" : "text-gray-300"}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
      </svg>
    </div>
  );
}

export default function RagMap({ nodes, activeStages, onToggleStage }: RagMapProps) {
  const readyStages = new Set(
    nodes.filter((n) => n.status === "ready").map((n) => n.rag_stage)
  );
  const queryReady = readyStages.has("query");
  const queryActive = activeStages.has("query");

  return (
    <section
      aria-label="Modular RAG Pipeline Map"
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-purple-600" />
          <h2 className="text-sm font-semibold text-gray-900">
            Modular RAG Rail
          </h2>
          <span className="text-xs text-gray-500">
            — คลิกที่บล็อกเพื่อเสียบหรือถอดออกจากท่อได้
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-gray-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-purple-600 bg-purple-100" />
            Plugged-in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-gray-300 bg-white" />
            Unplugged
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-gray-300 bg-gray-50" />
            Coming soon
          </span>
        </div>
      </div>

      {/* Ingestion & Prep Rail */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs">
          <div className="font-semibold text-gray-700">Raw Docs</div>
          <div className="text-[10px] text-gray-400">External</div>
        </div>

        <RailConnector active={activeStages.size > 0} />

        <div className="flex-1 rounded-xl border border-purple-200 bg-purple-50/40 p-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {INGEST_STAGES.map((stage) => {
              const isReady = readyStages.has(stage.id);
              const isActive = activeStages.has(stage.id);
              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={!isReady}
                  onClick={() => isReady && onToggleStage?.(stage.id)}
                  className={`relative rounded-lg px-3 py-2 text-left text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
                    isActive
                      ? "cursor-pointer border-2 border-purple-600 bg-white text-gray-900 shadow-sm shadow-purple-600/10"
                      : isReady
                        ? "cursor-pointer border border-gray-200 bg-white/80 text-gray-500 opacity-75 hover:border-purple-300 hover:opacity-100"
                        : "cursor-not-allowed border border-dashed border-gray-300 bg-gray-50 text-gray-400"
                  }`}
                >
                  {/* Lego top stud indicator */}
                  <span
                    aria-hidden="true"
                    className={`absolute -top-1.5 left-3 h-1.5 w-4 rounded-t-sm border-x border-t ${
                      isActive
                        ? "border-purple-600 bg-purple-600"
                        : isReady
                          ? "border-gray-300 bg-gray-200"
                          : "border-dashed border-gray-300 bg-gray-100"
                    }`}
                  />
                  <div className="flex items-center justify-between gap-1 font-semibold">
                    <span className={isActive ? "text-purple-700" : ""}>
                      {stage.label}
                    </span>
                    {isActive ? (
                      <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[9px] font-semibold text-purple-700">
                        ON
                      </span>
                    ) : !isReady ? (
                      <span className="rounded bg-gray-200/80 px-1.5 py-0.5 text-[9px] font-normal text-gray-500">
                        Soon
                      </span>
                    ) : (
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] text-gray-500">
                        OFF
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] text-gray-500">
                    {stage.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <RailConnector active={activeStages.size > 0} />

        <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs">
          <div className="font-semibold text-gray-700">Vector DB · LLM</div>
          <div className="text-[10px] text-gray-400">External</div>
        </div>
      </div>

      {/* Retrieval Path */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2.5 text-[11px] text-gray-500">
        <span className="font-medium text-gray-600">Retrieval Path:</span>
        <span className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-gray-600">
          User Query
        </span>
        <span>→</span>
        <span
          className={`rounded-md px-2 py-0.5 ${
            queryActive
              ? "border border-purple-600 bg-purple-100 font-semibold text-purple-700"
              : queryReady
                ? "border border-gray-200 bg-white text-gray-600"
                : "border border-dashed border-gray-300 bg-gray-50 text-gray-400"
          }`}
        >
          Query ({queryReady ? "Ready" : "Coming soon"})
        </span>
        <span>→</span>
        <span className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-gray-600">
          Vector DB
        </span>
      </div>
    </section>
  );
}
