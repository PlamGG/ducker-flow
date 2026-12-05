import type { NodeInfo, RagStage } from "@/types/duckerflow";
import type { SeatType } from "./stages";

export interface ModuleLinks {
  github?: string;
  huggingface?: string;
  dataset?: string;
}

export interface ModuleMetadata {
  id: string;
  stage: RagStage;
  seatType: SeatType;
  defaultSlot: number;
  released: boolean;
  thName: string;
  brand: string;
  projectName: string;
  monoName: string;
  whatItDoes: string;
  exampleBefore: string;
  exampleAfter: string;
  metric: string;
  latencyMs: number;
  modelSlug: string;
  links: ModuleLinks;
}

export const MODULES_METADATA: ModuleMetadata[] = [
  {
    id: "ducker_ocr",
    stage: "ingest",
    seatType: "head",
    defaultSlot: 0,
    released: false,
    thName: "ซ่อมคำเพี้ยนจากสแกน",
    brand: "DuckerOCR",
    projectName: "Coming soon",
    monoName: "ducker_ocr",
    whatItDoes: "โมดูลนี้กำลังอยู่ในระหว่างการพัฒนา จะเปิดให้ใช้งานเร็ว ๆ นี้",
    exampleBefore: "-",
    exampleAfter: "-",
    metric: "Coming soon",
    latencyMs: 0,
    modelSlug: "coming-soon",
    links: {},
  },
  {
    id: "ducker_pii",
    stage: "protect",
    seatType: "middle",
    defaultSlot: 0,
    released: true,
    thName: "ปกปิดข้อมูลส่วนตัว",
    brand: "DuckerPII",
    projectName: "DuckerPII-Thai-Base",
    monoName: "ducker_pii",
    whatItDoes:
      "ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทย (ชื่อ, เบอร์โทร, อีเมล, ที่อยู่, เลขบัตร) ด้วย ONNX INT8",
    exampleBefore: "คุณสมมติ โทร 080-000-0001",
    exampleAfter: "[NAME] โทร [PHONE]",
    metric: "Span F1 0.9954 · ~50.4ms",
    latencyMs: 50.4,
    modelSlug: "duckerpii-onnx-int8",
    links: {
      github: "https://github.com/PlamGG/DuckerPII-Thai-Gateway",
      huggingface: "https://huggingface.co/DuckerMaster/DuckerPII-Thai-Base",
      dataset: "https://huggingface.co/datasets/DuckerMaster/Thai-PII-Synthetic",
    },
  },
  {
    id: "ducker_address",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 0,
    released: true,
    thName: "แยกที่อยู่",
    brand: "DuckerAddress",
    projectName: "Thai-Address-Component-Parser",
    monoName: "ducker_address",
    whatItDoes:
      "แยกองค์ประกอบที่อยู่ไทย 5 ขั้น (Regex + GeoThai Trie + CRF) เป็นบ้านเลขที่ ซอย ถนน ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์",
    exampleBefore: "124/5 ต.ประชาธิปัตย์ อ.ธัญบุรี ปทุมธานี 12130",
    exampleAfter: "{subdistrict, district, 12130}",
    metric: "Macro-F1 0.9626 · p95 3.88ms",
    latencyMs: 6.3,
    modelSlug: "geothai-crf",
    links: {
      github: "https://github.com/PlamGG/Thai-Address-Component-Parser",
      huggingface:
        "https://huggingface.co/DuckerMaster/DuckerAddress-Parse-Thai-Base",
      dataset:
        "https://huggingface.co/datasets/DuckerMaster/Thai-Unstructured-Address-Parsing",
    },
  },
  {
    id: "ducker_time",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 1,
    released: true,
    thName: "แยกวันเวลา",
    brand: "DuckerTime",
    projectName: "Thai-Temporal-Normalizer",
    monoName: "ducker_time",
    whatItDoes:
      "แปลงวัน-เวลาภาษาไทยธรรมชาติ (นาฬิกา 6 ช่วง, พ.ศ. ย่อ, คำสัมพัทธ์, คืนข้ามวัน) เป็น ISO-8601 แบบ Rule-based",
    exampleBefore: "คืนวันศุกร์ ตีสอง",
    exampleAfter: "Saturday 02:00:00+07:00",
    metric: "p95 0.20ms · RAM 22.8MB",
    latencyMs: 4.0,
    modelSlug: "rule-based",
    links: {
      github: "https://github.com/PlamGG/Thai-Temporal-Normalizer",
      huggingface:
        "https://huggingface.co/DuckerMaster/DuckerTime-Normalize-Thai",
      dataset:
        "https://huggingface.co/datasets/DuckerMaster/Thai-Natural-DateTime-Dataset",
    },
  },
  {
    id: "ducker_sku",
    stage: "structure",
    seatType: "middle",
    defaultSlot: 2,
    released: false,
    thName: "แยกรหัสสินค้า",
    brand: "DuckerSKU",
    projectName: "Coming soon",
    monoName: "ducker_sku",
    whatItDoes: "โมดูลนี้กำลังอยู่ในระหว่างการพัฒนา จะเปิดให้ใช้งานเร็ว ๆ นี้",
    exampleBefore: "-",
    exampleAfter: "-",
    metric: "Coming soon",
    latencyMs: 0,
    modelSlug: "coming-soon",
    links: {},
  },
  {
    id: "ducker_chunk",
    stage: "chunk",
    seatType: "terminal",
    defaultSlot: 0,
    released: true,
    thName: "หั่นเอกสาร",
    brand: "DuckerChunk",
    projectName: "Thai-RAG-Clause-Chunker",
    monoName: "ducker_chunk",
    whatItDoes:
      "หั่นเอกสารไทยสำหรับ RAG (CPU-only, ไม่ใช้โมเดล/GPU): ซ่อม PDF noise, คงหัวตาราง Markdown และอ้างอิง page_range + start_char:end_char",
    exampleBefore: "หน้า 1/5 # สัญญาเช่า หากผู้เช่า...",
    exampleAfter: "contextual_text + page_range",
    metric: "CPU-only · 0 LLM/GPU",
    latencyMs: 2.5,
    modelSlug: "rule-based",
    links: {
      github: "https://github.com/PlamGG/Thai-RAG-Clause-Chunker",
    },
  },
  {
    id: "ducker_query",
    stage: "query",
    seatType: "side",
    defaultSlot: 0,
    released: false,
    thName: "แก้คำค้น",
    brand: "DuckerQuery",
    projectName: "Coming soon",
    monoName: "ducker_query",
    whatItDoes: "โมดูลนี้กำลังอยู่ในระหว่างการพัฒนา จะเปิดให้ใช้งานเร็ว ๆ นี้",
    exampleBefore: "-",
    exampleAfter: "-",
    metric: "Coming soon",
    latencyMs: 0,
    modelSlug: "coming-soon",
    links: {},
  },
];

export const MODULE_MAP = new Map<string, ModuleMetadata>(
  MODULES_METADATA.map((m) => [m.id, m])
);

export function getThaiNodeName(nodeId: string, nodes?: NodeInfo[]): string {
  const live = nodes?.find((n) => n.node_id === nodeId);
  if (live?.status === "ready" && live.catalog?.th_name) {
    return live.catalog.th_name;
  }
  return MODULE_MAP.get(nodeId)?.thName ?? nodeId;
}

function defaultSeatForStage(stage: RagStage): SeatType {
  if (stage === "ingest") return "head";
  if (stage === "query") return "side";
  if (stage === "chunk") return "terminal";
  return "middle";
}

export function buildModulesFromNodes(nodes: NodeInfo[]): ModuleMetadata[] {
  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));
  const result: ModuleMetadata[] = [];
  const seen = new Set<string>();

  for (const base of MODULES_METADATA) {
    seen.add(base.id);
    const live = nodeMap.get(base.id);
    if (!live) {
      result.push(base);
      continue;
    }
    const isReady = live.status === "ready";
    if (isReady && live.catalog) {
      result.push({
        id: live.node_id,
        stage: live.rag_stage,
        seatType: live.catalog.seat_type ?? base.seatType,
        defaultSlot: live.catalog.default_slot ?? base.defaultSlot,
        released: true,
        thName: live.catalog.th_name,
        brand: live.catalog.brand,
        projectName: live.catalog.project_name,
        monoName: live.node_id,
        whatItDoes: live.catalog.what_it_does,
        exampleBefore: live.catalog.example_before,
        exampleAfter: live.catalog.example_after,
        metric: live.catalog.metric,
        latencyMs: live.catalog.latency_ms,
        modelSlug: live.catalog.model_slug,
        links: live.catalog.links ?? {},
      });
    } else if (isReady) {
      result.push({ ...base, stage: live.rag_stage, released: true });
    } else {
      result.push({
        ...base,
        released: false,
        projectName: "Coming soon",
        whatItDoes: "โมดูลนี้กำลังอยู่ในระหว่างการพัฒนา จะเปิดให้ใช้งานเร็ว ๆ นี้",
        exampleBefore: "-",
        exampleAfter: "-",
        metric: "Coming soon",
        latencyMs: 0,
        modelSlug: "coming-soon",
        links: {},
      });
    }
  }

  // Support brand-new backend modules added dynamically without editing frontend
  for (const live of nodes) {
    if (seen.has(live.node_id)) continue;
    const isReady = live.status === "ready";
    const cat = isReady ? live.catalog : null;
    result.push({
      id: live.node_id,
      stage: live.rag_stage,
      seatType: cat?.seat_type ?? defaultSeatForStage(live.rag_stage),
      defaultSlot: cat?.default_slot ?? 0,
      released: isReady,
      thName: cat?.th_name ?? live.node_id,
      brand: cat?.brand ?? live.node_id,
      projectName: cat?.project_name ?? (isReady ? live.model : "Coming soon"),
      monoName: live.node_id,
      whatItDoes:
        cat?.what_it_does ??
        (isReady
          ? `โมดูล ${live.node_id} พร้อมใช้งานจาก Backend`
          : "โมดูลนี้กำลังอยู่ในระหว่างการพัฒนา จะเปิดให้ใช้งานเร็ว ๆ นี้"),
      exampleBefore: cat?.example_before ?? "-",
      exampleAfter: cat?.example_after ?? "-",
      metric: cat?.metric ?? (isReady ? live.version.slice(0, 12) : "Coming soon"),
      latencyMs: cat?.latency_ms ?? 0,
      modelSlug: cat?.model_slug ?? (isReady ? live.model : "coming-soon"),
      links: cat?.links ?? {},
    });
  }

  return result;
}
