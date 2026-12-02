"use client";

import type { NodeInfo, PipelineRunResponse } from "@/types/duckerflow";

interface TracePanelProps {
  result: PipelineRunResponse | null;
  nodes: NodeInfo[];
}

export default function TracePanel({ result, nodes }: TracePanelProps) {
  if (!result) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
        กด <strong className="text-purple-700">Run Pipeline</strong> เพื่อดูผลลัพธ์และ Latency Trace
      </div>
    );
  }

  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));
  const maxLatency = Math.max(...result.trace.map((t) => t.latency_ms), 1);
  const addressEntries = Object.entries(result.extracted.address);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-xs">
        <span className="font-mono text-gray-600">
          request_id: <strong className="text-gray-900">{result.request_id}</strong>
        </span>
        <span className="font-mono font-semibold tabular-nums text-purple-700">
          Total: {result.total_latency_ms.toFixed(2)} ms
        </span>
      </div>

      <div className="space-y-2">
        {result.trace.map((item) => {
          const meta = nodeMap.get(item.node);
          const pct = Math.max(5, Math.min(100, (item.latency_ms / maxLatency) * 100));
          const badgeColor =
            item.status === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : item.status === "unavailable"
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-rose-200 bg-rose-50 text-rose-700";

          return (
            <div
              key={`${item.step}-${item.node}`}
              className="rounded-xl border border-gray-200 bg-white p-3 text-xs transition-colors hover:border-purple-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-gray-400">0{item.step}</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {item.node}
                  </span>
                  {meta && (
                    <span className="rounded-md border border-purple-200 bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700">
                      {meta.rag_stage}
                    </span>
                  )}
                  <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${badgeColor}`}>
                    {item.status}
                  </span>
                </div>
                <span className="font-mono font-medium tabular-nums text-gray-800">
                  {item.latency_ms.toFixed(2)} ms
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-gray-400">
                <span>rev: {meta?.version?.slice(0, 10) ?? "-"}</span>
                {item.error && <span className="text-rose-600">{item.error}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Extracted Preview */}
      <div className="space-y-2.5 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-gray-800">Extracted Data</span>
          <span className="font-mono text-[11px] text-gray-500">
            {result.extracted.pii.length} PII · {addressEntries.length} Address ·{" "}
            {result.extracted.datetime.length} Time
          </span>
        </div>

        {addressEntries.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {addressEntries.map(([k, v]) => (
              <span
                key={k}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600"
              >
                <span className="text-gray-400">{k}:</span>{" "}
                <span className="font-medium text-gray-900">{v}</span>
              </span>
            ))}
          </div>
        )}

        {result.extracted.datetime.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {result.extracted.datetime.map((dt, i) => (
              <span
                key={i}
                className="rounded-md border border-purple-200 bg-purple-100/80 px-2 py-1 font-mono text-[11px] font-medium text-purple-800"
              >
                {String(dt.iso_value ?? dt.iso ?? JSON.stringify(dt))}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
