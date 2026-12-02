"use client";

import type { NodeInfo, PipelineRunResponse } from "@/types/duckerflow";

interface TracePanelProps {
  result: PipelineRunResponse | null;
  nodes: NodeInfo[];
}

export default function TracePanel({ result, nodes }: TracePanelProps) {
  if (!result) {
    return (
      <div className="rounded-lg border border-dashed border-white/10 p-6 text-center text-sm text-[#A1A1AA]">
        กด <strong className="text-white">Run Pipeline</strong> เพื่อดูผลลัพธ์และ Latency Trace
      </div>
    );
  }

  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));
  const maxLatency = Math.max(...result.trace.map((t) => t.latency_ms), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-zinc-950/70 px-3 py-2 text-xs">
        <span className="font-mono text-[#A1A1AA]">
          request_id: <strong className="text-[#FAFAFA]">{result.request_id}</strong>
        </span>
        <span className="font-mono font-semibold tabular-nums text-purple-300">
          Total: {result.total_latency_ms.toFixed(2)} ms
        </span>
      </div>

      <div className="space-y-2">
        {result.trace.map((item) => {
          const meta = nodeMap.get(item.node);
          const pct = Math.max(4, Math.min(100, (item.latency_ms / maxLatency) * 100));
          const badgeColor =
            item.status === "ok"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : item.status === "unavailable"
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                : "bg-rose-500/15 text-rose-300 border border-rose-500/30";

          return (
            <div
              key={`${item.step}-${item.node}`}
              className="rounded-lg border border-white/10 bg-zinc-900/70 p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-zinc-500">#{item.step}</span>
                  <span className="font-mono font-semibold text-[#FAFAFA]">
                    {item.node}
                  </span>
                  {meta && (
                    <span className="rounded border border-purple-500/30 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-200">
                      {meta.rag_stage}
                    </span>
                  )}
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badgeColor}`}>
                    {item.status}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-zinc-200">
                  {item.latency_ms.toFixed(2)} ms
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#A1A1AA]">
                <span>version: {meta?.version?.slice(0, 10) ?? "-"}</span>
                {item.error && <span className="text-rose-400">{item.error}</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-lg border border-white/10 bg-zinc-950/60 p-3 text-xs">
        <div className="mb-2 font-semibold text-zinc-300">Extracted Entities</div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded border border-white/10 bg-zinc-900/80 p-2.5">
            <div className="text-[10px] font-medium text-[#A1A1AA]">PII Masked</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#FAFAFA]">
              {result.extracted.pii.length} items
            </div>
          </div>
          <div className="rounded border border-white/10 bg-zinc-900/80 p-2.5">
            <div className="text-[10px] font-medium text-[#A1A1AA]">Address Fields</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#FAFAFA]">
              {Object.keys(result.extracted.address).length} fields
            </div>
          </div>
          <div className="rounded border border-white/10 bg-zinc-900/80 p-2.5">
            <div className="text-[10px] font-medium text-[#A1A1AA]">Datetime</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#FAFAFA]">
              {result.extracted.datetime.length} items
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
