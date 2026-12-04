import type { RagStage } from "@/types/duckerflow";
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
    projectName: "Thai-OCR-Error-Restorer",
    monoName: "ducker_ocr",
    whatItDoes:
      "แก้คำเพี้ยนจาก OCR ภาษาไทย (Rule-based <0.1ms + ByT5 INT8) พร้อม Hard Token Masking กันตัวเลขเพี้ยน 100%",
    exampleBefore: "ใบกำกัขภาษี 4,500 บาท",
    exampleAfter: "ใบกำกับภาษี 4,500 บาท",
    metric: "CER -5.56% · DPR 100%",
    latencyMs: 0,
    modelSlug: "byt5-int8",
    links: {
      github: "https://github.com/PlamGG/Thai-OCR-Error-Restorer",
      huggingface: "https://huggingface.co/DuckerMaster/DuckerOCR-Thai-Restore",
      dataset: "https://huggingface.co/datasets/DuckerMaster/Thai-OCR-Error",
    },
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
    projectName: "Thai-Ecommerce-SKU-Parser",
    monoName: "ducker_sku",
    whatItDoes:
      "สกัดคุณลักษณะสินค้าไทย 7 ประเภท (Brand, Color, Size, Material, Gender, Quantity, Unit) และแปลงหน่วยแพ็คด้วย Regex + WangchanBERTa INT8",
    exampleBefore: "เสื้อยืดสีดำ ไซส์ XL แพ็ค 3 ตัว",
    exampleAfter: "color: ดำ, size: XL, 3 pcs",
    metric: "Span F1 0.8060 · Unit 98.8%",
    latencyMs: 0,
    modelSlug: "wangchanberta-int8",
    links: {
      huggingface:
        "https://huggingface.co/DuckerMaster/DuckerSKU-Parse-Thai-Base",
      dataset:
        "https://huggingface.co/datasets/DuckerMaster/Thai-Ecommerce-SKU-Synthetic",
    },
  },
  {
    id: "ducker_chunk",
    stage: "chunk",
    seatType: "terminal",
    defaultSlot: 0,
    released: false,
    thName: "หั่นเอกสาร",
    brand: "DuckerChunk",
    projectName: "Thai-RAG-Clause-Chunker",
    monoName: "ducker_chunk",
    whatItDoes:
      "หั่นเอกสารไทยสำหรับ RAG (CPU-only, ไม่ใช้โมเดล/GPU): ซ่อม PDF noise, คงหัวตาราง Markdown และอ้างอิง page_range + start_char:end_char",
    exampleBefore: "หน้า 1/5 # สัญญาเช่า หากผู้เช่า...",
    exampleAfter: "contextual_text + page_range",
    metric: "CPU-only · 0 LLM/GPU",
    latencyMs: 0,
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
    projectName: "Thai-Query-Autocomplete-Engine",
    monoName: "ducker_query",
    whatItDoes:
      "เติมคำค้นอัตโนมัติ แก้ลืมเปลี่ยนแป้นเกษมณี แก้คำสะกดผิด และเกลาคำค้น RAG ด้วย Trie (<10ms) + DuckerQuery GGUF",
    exampleBefore: "Lk]k / ดฟหะฟยร",
    exampleAfter: "ศาลา / fastapi",
    metric: "Tier1 <10ms · Sim 0.94",
    latencyMs: 0,
    modelSlug: "trie-gguf",
    links: {
      huggingface: "https://huggingface.co/DuckerMaster/DuckerQuery-0.5B-Thai",
      dataset:
        "https://huggingface.co/datasets/DuckerMaster/Thai-Query-Rewriting-Dataset",
    },
  },
];

export const MODULE_MAP = new Map<string, ModuleMetadata>(
  MODULES_METADATA.map((m) => [m.id, m])
);

export function getThaiNodeName(nodeId: string): string {
  return MODULE_MAP.get(nodeId)?.thName ?? nodeId;
}
