"use client";

import { MODULES_METADATA } from "@/data/modules";
import { STAGE_THEME } from "@/data/stages";
import type { NodeInfo } from "@/types/duckerflow";

interface ModuleCatalogProps {
  viewMode: "simple" | "dev";
  nodes: NodeInfo[];
}

function renderLinkChip(label: string, url?: string) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-lg border border-[#E9D5FF] bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#E9D5FF]"
    >
      {label}
    </a>
  );
}

export default function ModuleCatalog({ viewMode, nodes }: ModuleCatalogProps) {
  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));

  return (
    <footer
      id="all-modules"
      aria-label="โมดูลทั้งหมด"
      className="flex flex-col gap-3 pb-6"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] leading-[30px] font-bold tracking-[-0.3px] text-[#1F1B2E]">
          โมดูลทั้งหมด
        </h2>
        <p className="text-[14px] leading-[22px] text-[#1F1B2E]">
          DuckerFlow คือศูนย์รวมโมดูล Thai NLP — เลือกต่อเฉพาะชิ้นที่ RAG
          ภาษาไทยของคุณต้องการ
        </p>
        <p className="text-[12px] leading-[18px] text-[#6B6880]">
          บางโมดูลกำลังเตรียมเผยแพร่ — ติดตามที่ GitHub ของโปรเจกต์
        </p>
      </div>

      {/* Wider DuckerFlow Hub Card above the 7 module cards */}
      <div className="mini-brick-card flex flex-col justify-between gap-3 rounded-xl border-2 border-[#E9D5FF] bg-white p-4 md:flex-row md:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className="h-6 w-2.5 shrink-0 rounded-md bg-[#9333EA]"
              aria-hidden="true"
            />
            <h3 className="text-[16px] leading-6 font-semibold text-[#1F1B2E]">
              DuckerFlow Hub
            </h3>
          </div>
          <p className="thai-wrap text-[14px] leading-[22px] text-[#6B6880]">
            ศูนย์รวมทุกโมดูล พร้อมแผนภาพ RAG Map และตัวอย่างต่อ Vector DB
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a
            href="https://github.com/PlamGG/ducker-flow"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#9333EA] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#7E22CE]"
          >
            <span>ดูบน GitHub</span>
          </a>
        </div>
      </div>

      {/* 7 Module Cards Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {MODULES_METADATA.map((mod) => {
          const liveNode = nodeMap.get(mod.id);
          const isReady = liveNode ? liveNode.status === "ready" : false;
          const theme = STAGE_THEME[mod.stage];

          return (
            <article
              key={mod.id}
              className="mini-brick-card flex flex-col overflow-hidden rounded-xl border border-[#E7E5EF] bg-white"
            >
              <div className={`h-1.5 w-full ${theme.strip}`} />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <div>
                  <h3 className="text-[14px] leading-5 font-semibold text-[#1F1B2E]">
                    {mod.thName}
                  </h3>
                  <p className="text-[11px] font-medium text-[#6B6880]">
                    {mod.projectName}
                    {viewMode === "dev" && (
                      <span className="font-mono text-[11px]">
                        {" "}
                        · {mod.monoName}
                      </span>
                    )}
                  </p>
                </div>

                <p className="thai-wrap text-[12px] leading-[18px] text-[#6B6880]">
                  {mod.whatItDoes}
                </p>

                <div className="font-mono-thai thai-wrap rounded-lg border border-[#E7E5EF] bg-[#FAFAFC] px-2 py-1 text-[11px]">
                  <span className="text-[#6B6880]">{mod.exampleBefore}</span>
                  <span className="mx-1 text-[#4C1D95]">→</span>
                  <span className="font-semibold text-[#1F1B2E]">
                    {mod.exampleAfter}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {mod.released ? (
                    <>
                      <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#134E4A]">
                        พัฒนาเสร็จแล้ว
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isReady
                            ? "bg-[#F3E8FF] text-[#4C1D95]"
                            : "bg-[#F4F4F5] text-[#1F1B2E]"
                        }`}
                      >
                        {isReady ? "เล่นได้ในเดโม" : "เร็ว ๆ นี้ในเดโม"}
                      </span>
                    </>
                  ) : (
                    <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#6B6880]">
                      เร็ว ๆ นี้
                    </span>
                  )}
                  {viewMode === "dev" && (
                    <span className="ml-auto font-mono text-[11px] text-[#6B6880]">
                      {mod.metric}
                    </span>
                  )}
                </div>

                {mod.released && (
                  <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-[#E7E5EF] pt-1">
                    <span className="mr-1 text-[11px] font-medium text-[#6B6880]">
                      อ่านต่อ:
                    </span>
                    {renderLinkChip("GitHub", mod.links.github)}
                    {renderLinkChip("Hugging Face", mod.links.huggingface)}
                    {renderLinkChip("Dataset", mod.links.dataset)}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </footer>
  );
}
