"use client";

import type { RagStage } from "@/types/duckerflow";

interface ModuleCatalogProps {
  viewMode: "simple" | "dev";
}

interface LinkChip {
  active: boolean;
  label: string;
  url?: string;
}

interface CatalogModule {
  id: string;
  stage: RagStage;
  thName: string;
  projectName: string;
  monoName: string;
  whatItDoes: string;
  exampleBefore: string;
  exampleAfter: string;
  status: "ON" | "COMING_SOON";
  badge1: string;
  badge2: string;
  metric: string;
  links: {
    github?: LinkChip;
    hf?: LinkChip;
    dataset?: LinkChip;
  };
}

const STAGE_STRIP: Record<RagStage, string> = {
  ingest: "bg-[#64748B]",
  protect: "bg-[#9333EA]",
  structure: "bg-[#0EA5E9]",
  chunk: "bg-[#EC4899]",
  query: "bg-[#6366F1]",
};

const CATALOG_MODULES: CatalogModule[] = [
  {
    id: "ducker_ocr",
    stage: "ingest",
    thName: "ซ่อมคำเพี้ยนจากสแกน",
    projectName: "Thai-OCR-Error-Restorer",
    monoName: "ducker_ocr",
    whatItDoes:
      "แก้คำเพี้ยนจาก OCR ภาษาไทย (Rule-based <0.1ms + ByT5 INT8) พร้อม Hard Token Masking กันตัวเลขเพี้ยน 100%",
    exampleBefore: "ใบกำกัขภาษี 4,500 บาท",
    exampleAfter: "ใบกำกับภาษี 4,500 บาท",
    status: "COMING_SOON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เร็ว ๆ นี้ในเดโม",
    metric: "CER -5.56% · DPR 100%",
    links: {
      github: {
        active: true,
        label: "GitHub",
        url: "https://github.com/PlamGG/Thai-OCR-Error-Restorer",
      },
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerOCR-Thai-Restore",
      },
      dataset: {
        active: true,
        label: "Dataset",
        url: "https://huggingface.co/datasets/DuckerMaster/Thai-OCR-Error",
      },
    },
  },
  {
    id: "ducker_pii",
    stage: "protect",
    thName: "ปกปิดข้อมูลส่วนตัว",
    projectName: "DuckerPII-Thai-Base",
    monoName: "ducker_pii",
    whatItDoes:
      "ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทย (ชื่อ, เบอร์โทร, อีเมล, ที่อยู่, เลขบัตร) ด้วย ONNX INT8",
    exampleBefore: "คุณสมมติ โทร 080-000-0001",
    exampleAfter: "[NAME] โทร [PHONE]",
    status: "ON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เล่นได้ในเดโม",
    metric: "Span F1 0.9954 · ~50.4ms",
    links: {
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerPII-Thai-Base",
      },
    },
  },
  {
    id: "ducker_address",
    stage: "structure",
    thName: "แยกที่อยู่",
    projectName: "Thai-Address-Component-Parser",
    monoName: "ducker_address",
    whatItDoes:
      "แยกองค์ประกอบที่อยู่ไทย 5 ขั้น (Regex + GeoThai Trie + CRF) เป็นบ้านเลขที่ ซอย ถนน ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์",
    exampleBefore: "124/5 ต.ประชาธิปัตย์ อ.ธัญบุรี ปทุมธานี 12130",
    exampleAfter: "{subdistrict, district, 12130}",
    status: "ON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เล่นได้ในเดโม",
    metric: "Macro-F1 0.9626 · p95 3.88ms",
    links: {
      github: {
        active: true,
        label: "GitHub",
        url: "https://github.com/PlamGG/Thai-Address-Component-Parser",
      },
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerAddress-Parse-Thai-Base",
      },
      dataset: {
        active: true,
        label: "Dataset",
        url: "https://huggingface.co/datasets/DuckerMaster/Thai-Unstructured-Address-Parsing",
      },
    },
  },
  {
    id: "ducker_time",
    stage: "structure",
    thName: "แยกวันเวลา",
    projectName: "Thai-Temporal-Normalizer",
    monoName: "ducker_time",
    whatItDoes:
      "แปลงวัน-เวลาภาษาไทยธรรมชาติ (นาฬิกา 6 ช่วง, พ.ศ. ย่อ, คำสัมพัทธ์, คืนข้ามวัน) เป็น ISO-8601 แบบ Rule-based",
    exampleBefore: "คืนวันศุกร์ ตีสอง",
    exampleAfter: "Saturday 02:00:00+07:00",
    status: "ON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เล่นได้ในเดโม",
    metric: "p95 0.20ms · RAM 22.8MB",
    links: {
      github: {
        active: true,
        label: "GitHub",
        url: "https://github.com/PlamGG/Thai-Temporal-Normalizer",
      },
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerTime-Normalize-Thai",
      },
      dataset: {
        active: true,
        label: "Dataset",
        url: "https://huggingface.co/datasets/DuckerMaster/Thai-Natural-DateTime-Dataset",
      },
    },
  },
  {
    id: "ducker_sku",
    stage: "structure",
    thName: "แยกรหัสสินค้า",
    projectName: "Thai-Ecommerce-SKU-Parser",
    monoName: "ducker_sku",
    whatItDoes:
      "สกัดคุณลักษณะสินค้าไทย 7 ประเภท (Brand, Color, Size, Material, Gender, Quantity, Unit) และแปลงหน่วยแพ็คด้วย Regex + WangchanBERTa INT8",
    exampleBefore: "เสื้อยืดสีดำ ไซส์ XL แพ็ค 3 ตัว",
    exampleAfter: "color: ดำ, size: XL, 3 pcs",
    status: "COMING_SOON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เร็ว ๆ นี้ในเดโม",
    metric: "Span F1 0.8060 · Unit 98.8%",
    links: {
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerSKU-Parse-Thai-Base",
      },
      dataset: {
        active: true,
        label: "Dataset",
        url: "https://huggingface.co/datasets/DuckerMaster/Thai-Ecommerce-SKU-Synthetic",
      },
    },
  },
  {
    id: "ducker_chunk",
    stage: "chunk",
    thName: "หั่นเอกสาร",
    projectName: "Thai-RAG-Clause-Chunker",
    monoName: "ducker_chunk",
    whatItDoes:
      "หั่นเอกสารไทยสำหรับ RAG (CPU-only, ไม่ใช้โมเดล/GPU): ซ่อม PDF noise, คงหัวตาราง Markdown และอ้างอิง page_range + start_char:end_char",
    exampleBefore: "หน้า 1/5 # สัญญาเช่า หากผู้เช่า...",
    exampleAfter: "contextual_text + page_range",
    status: "COMING_SOON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เร็ว ๆ นี้ในเดโม",
    metric: "CPU-only · 0 LLM/GPU",
    links: {
      github: {
        active: true,
        label: "GitHub",
        url: "https://github.com/PlamGG/Thai-RAG-Clause-Chunker",
      },
    },
  },
  {
    id: "ducker_query",
    stage: "query",
    thName: "แก้คำค้น",
    projectName: "Thai-Query-Autocomplete-Engine",
    monoName: "ducker_query",
    whatItDoes:
      "เติมคำค้นอัตโนมัติ แก้ลืมเปลี่ยนแป้นเกษมณี แก้คำสะกดผิด และเกลาคำค้น RAG ด้วย Trie (<10ms) + DuckerQuery GGUF",
    exampleBefore: "Lk]k / ดฟหะฟยร",
    exampleAfter: "ศาลา / fastapi",
    status: "COMING_SOON",
    badge1: "พัฒนาเสร็จแล้ว",
    badge2: "เร็ว ๆ นี้ในเดโม",
    metric: "Tier1 <10ms · Sim 0.94",
    links: {
      hf: {
        active: true,
        label: "Hugging Face",
        url: "https://huggingface.co/DuckerMaster/DuckerQuery-0.5B-Thai",
      },
      dataset: {
        active: true,
        label: "Dataset",
        url: "https://huggingface.co/datasets/DuckerMaster/Thai-Query-Rewriting-Dataset",
      },
    },
  },
];

function renderChip(link?: LinkChip) {
  if (!link) return null;
  if (link.active && link.url) {
    return (
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-lg border border-[#E9D5FF] bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#E9D5FF]"
      >
        {link.label}
      </a>
    );
  }
  return (
    <span className="inline-flex cursor-default items-center gap-1 rounded-lg border border-dashed border-[#9CA3AF] bg-[#FAFAFC] px-2 py-0.5 text-[11px] font-medium text-[#1F1B2E]">
      {link.label}
    </span>
  );
}

export default function ModuleCatalog({ viewMode }: ModuleCatalogProps) {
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
        {CATALOG_MODULES.map((mod) => (
          <article
            key={mod.id}
            className="mini-brick-card flex flex-col overflow-hidden rounded-xl border border-[#E7E5EF] bg-white"
          >
            <div className={`h-1.5 w-full ${STAGE_STRIP[mod.stage]}`} />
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
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#134E4A]">
                  {mod.badge1}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    mod.status === "COMING_SOON"
                      ? "bg-[#F4F4F5] text-[#1F1B2E]"
                      : "bg-[#F3E8FF] text-[#4C1D95]"
                  }`}
                >
                  {mod.badge2}
                </span>
                {viewMode === "dev" && (
                  <span className="ml-auto font-mono text-[11px] text-[#6B6880]">
                    {mod.metric}
                  </span>
                )}
              </div>

              <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-[#E7E5EF] pt-1">
                <span className="mr-1 text-[11px] font-medium text-[#6B6880]">
                  อ่านต่อ:
                </span>
                {renderChip(mod.links.github)}
                {renderChip(mod.links.hf)}
                {renderChip(mod.links.dataset)}
              </div>
            </div>
          </article>
        ))}
      </div>
    </footer>
  );
}
