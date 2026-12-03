"use client";

import type { NodeInfo, PipelineRunResponse, RagStage } from "@/types/duckerflow";

interface TracePanelProps {
  result: PipelineRunResponse | null;
  nodes: NodeInfo[];
  viewMode?: "simple" | "dev";
}

const THAI_NODE_NAMES: Record<string, string> = {
  ducker_address: "แยกที่อยู่",
  ducker_time: "แยกวันเวลา",
  ducker_pii: "ปกปิดข้อมูลส่วนตัว",
  ducker_chunk: "หั่นเอกสาร",
  ducker_sku: "แยกรหัสสินค้า",
  ducker_query: "แก้คำค้น",
  ducker_ocr: "ซ่อมคำเพี้ยนจากสแกน",
};

const STAGE_STYLE: Record<
  RagStage,
  { bar: string; pill: string; text: string }
> = {
  ingest: {
    bar: "bg-[#64748B]",
    pill: "bg-[#F4F4F5] border-[#64748B]",
    text: "text-[#1F1B2E]",
  },
  protect: {
    bar: "bg-[#9333EA]",
    pill: "bg-[#F3E8FF] border-[#E9D5FF]",
    text: "text-[#4C1D95]",
  },
  structure: {
    bar: "bg-[#0EA5E9]",
    pill: "bg-[#E0F2FE] border-[#0EA5E9]",
    text: "text-[#0369A1]",
  },
  chunk: {
    bar: "bg-[#EC4899]",
    pill: "bg-[#FCE7F3] border-[#EC4899]",
    text: "text-[#BE185D]",
  },
  query: {
    bar: "bg-[#6366F1]",
    pill: "bg-[#EEF2FF] border-[#6366F1]",
    text: "text-[#4338CA]",
  },
};

export default function TracePanel({
  result,
  nodes,
  viewMode = "dev",
}: TracePanelProps) {
  if (!result) {
    return (
      <div className="rounded border border-dashed border-[#E7E5EF] p-8 text-center text-[13px] text-[#6B6880]">
        กด <strong className="text-[#4C1D95]">▶ รันท่อ / Run Pipeline</strong>{" "}
        เพื่อดูผลลัพธ์
      </div>
    );
  }

  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));
  const traceSumMs = Math.max(
    result.trace.reduce((acc, t) => acc + t.latency_ms, 0),
    1
  );

  // Build cumulative start/end offsets for true waterfall
  let cursorMs = 0;
  const waterfallRows = result.trace.map((item) => {
    const startMs = cursorMs;
    cursorMs += item.latency_ms;
    const startPct = Math.min(92, Math.round((startMs / traceSumMs) * 100));
    const durPct = Math.max(8, Math.round((item.latency_ms / traceSumMs) * 100));
    const stage = nodeMap.get(item.node)?.rag_stage ?? "protect";
    return {
      ...item,
      startPct,
      widthPct: Math.min(100 - startPct, durPct),
      stage,
    };
  });

  // Collect extracted entities as [TAG] + value pills with stage colors
  const entityPills: Array<{ tag: string; value: string; stage: RagStage }> = [];
  for (const piiItem of result.extracted.pii) {
    const typeRaw = String(piiItem.type || "PII").toUpperCase();
    const tag = typeRaw.startsWith("[") ? typeRaw : `[${typeRaw}]`;
    const val = String(piiItem.span ?? "");
    entityPills.push({ tag, value: val, stage: "protect" });
  }
  for (const [k, v] of Object.entries(result.extracted.address)) {
    if (v) {
      entityPills.push({ tag: "[ADDRESS]", value: `${k}: ${v}`, stage: "structure" });
    }
  }
  for (const dt of result.extracted.datetime) {
    const val = String(dt.iso_value ?? dt.iso ?? dt.text ?? JSON.stringify(dt));
    entityPills.push({ tag: "[DATE]", value: val, stage: "structure" });
  }

  return (
    <div className="flex flex-col gap-4">
      {/* True Waterfall */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
            เวลาประมวลผลต่อเนื่อง (Waterfall)
          </h3>
          {viewMode === "dev" && (
            <span className="font-mono text-[11px] font-medium text-[#6B6880]">
              Cumulative ms
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {waterfallRows.map((row) => {
            const cfg = STAGE_STYLE[row.stage] ?? STAGE_STYLE.protect;
            const displayName = THAI_NODE_NAMES[row.node] ?? row.node;
            return (
              <div key={`${row.step}-${row.node}`} className="flex flex-col gap-0.5">
                <div className="grid grid-cols-[140px_1fr_64px] items-center gap-2">
                  <span className="thai-wrap text-[12px] leading-[18px] text-[#1F1B2E]">
                    {displayName}
                  </span>
                  <div className="relative h-3 overflow-hidden rounded-full bg-[#F4F4F5]">
                    <div
                      className={`absolute top-0 h-full rounded-full transition-all duration-300 ${cfg.bar}`}
                      style={{
                        left: `${row.startPct}%`,
                        width: `${row.widthPct}%`,
                      }}
                    />
                  </div>
                  <span className="text-right font-mono text-[11px] font-medium text-[#6B6880] tabular-nums">
                    {row.latency_ms.toFixed(1)} ms
                  </span>
                </div>
                {viewMode === "dev" && (
                  <div className="pl-[148px] font-mono text-[11px] text-[#6B6880]">
                    status: {row.status} · fallback: {String(row.fallback_used)} ·
                    error: {row.error ?? "null"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Entity Pills */}
      <div className="flex flex-col gap-2 border-t border-[#E7E5EF] pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
            ข้อมูลที่สกัดได้
          </h3>
          <span className="font-mono text-[11px] font-medium text-[#4C1D95] tabular-nums">
            {entityPills.length} entities
          </span>
        </div>

        {entityPills.length === 0 ? (
          <p className="text-[12px] text-[#6B6880]">
            ไม่พบข้อมูลที่สกัดได้สำหรับข้อความนี้
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {entityPills.map((ent, idx) => {
              const cfg = STAGE_STYLE[ent.stage] ?? STAGE_STYLE.protect;
              return (
                <div
                  key={`${ent.tag}-${idx}`}
                  className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded border px-2 py-1 ${cfg.pill}`}
                >
                  <span
                    className={`font-mono text-[11px] font-semibold ${cfg.text}`}
                  >
                    {ent.tag}
                  </span>
                  <span className="text-[12px] text-[#1F1B2E]">
                    {ent.value}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
