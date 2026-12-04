import type { NodeInfo, PipelineRunResponse, PresetInfo } from "@/types/duckerflow";

export const STATIC_NODES: NodeInfo[] = [
  {
    node_id: "ducker_address",
    rag_stage: "structure",
    version: "305d0d3",
    model: "DuckerMaster/DuckerAddress-Parse-Thai-Base (CRF)",
    status: "ready",
  },
  {
    node_id: "ducker_time",
    rag_stage: "structure",
    version: "2d3fb43",
    model: "none",
    status: "ready",
  },
  {
    node_id: "ducker_pii",
    rag_stage: "protect",
    version: "fccf4757e95b7b08fa874c29d30f7ce482a2a8ba",
    model: "DuckerMaster/DuckerPII-Thai-Base (onnx/model_int8.onnx)",
    status: "ready",
  },
  {
    node_id: "ducker_chunk",
    rag_stage: "chunk",
    version: "pending",
    model: "Coming soon",
    status: "unavailable",
    message: "Coming soon",
  },
  {
    node_id: "ducker_sku",
    rag_stage: "structure",
    version: "pending",
    model: "Coming soon",
    status: "unavailable",
    message: "Coming soon",
  },
  {
    node_id: "ducker_query",
    rag_stage: "query",
    version: "pending",
    model: "Coming soon",
    status: "unavailable",
    message: "Coming soon",
  },
  {
    node_id: "ducker_ocr",
    rag_stage: "ingest",
    version: "pending",
    model: "Coming soon",
    status: "unavailable",
    message: "Coming soon",
  },
];

export const STATIC_PRESETS: PresetInfo[] = [
  {
    preset_id: "order_extraction",
    title: "Order Extraction",
    description:
      "สกัดที่อยู่และวันเวลา ก่อนปิดบังข้อมูลส่วนบุคคล (PDPA) เพื่อสาธิตผลของการจัดลำดับโหนด",
    rag_stage: ["structure", "protect"],
    status: "ready",
    steps: [
      { node: "ducker_address", enabled: true, config: {} },
      { node: "ducker_time", enabled: true, config: {} },
      { node: "ducker_pii", enabled: true, config: { mask_mode: "tag" } },
    ],
    samples: [
      {
        kind: "happy",
        label: "ข้อมูลสมมติ: คำสั่งซื้อต่างจังหวัด + เวลานัดรับ",
        input_text:
          "ส่งพัสดุให้ คุณวราภรณ์ สุขใจ 88/19 ม.4 ต.สุเทพ อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50200 โทร 089-765-4321 นัดรับพรุ่งนี้ 10 โมงเช้า",
      },
    ],
  },
  {
    preset_id: "pdpa_masking",
    title: "PDPA Masking",
    description: "ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทยก่อนส่งต่อเข้า LLM หรือระบบจัดเก็บ",
    rag_stage: ["protect"],
    status: "ready",
    steps: [{ node: "ducker_pii", enabled: true, config: { mask_mode: "tag" } }],
    samples: [
      {
        kind: "happy",
        label: "ข้อมูลสมมติ: ยืนยันตัวตนและบัญชีครบ 6 ประเภท PII",
        input_text:
          "ยืนยันตัวตน คุณสมชาย ใจดี โทร 081-234-5678 อีเมล somchai@mail.com เลขบัตร 1100700001234 บัญชี กสิกรไทย 1234567890",
      },
    ],
  },
];

export const STATIC_PRECOMPUTED_RESPONSE: PipelineRunResponse = {
  request_id: "df_static_preview",
  total_latency_ms: 111.05,
  raw_input_text:
    "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง",
  current_text:
    "ส่งสินค้าให้ [NAME] [ADDRESS] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง",
  final_text:
    "ส่งสินค้าให้ [NAME] [ADDRESS] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง",
  chunks: [],
  extracted: {
    pii: [
      { type: "NAME", span: "คุณสมมติ ใจดี" },
      { type: "ADDRESS", span: "99/1 ซ.ทดสอบ 5 แขวงคลองเตย เขตคลองเตย กทม 10110" },
      { type: "PHONE", span: "080-000-0001" },
    ],
    sku: {},
    address: {
      house_no: "99/1",
      lane_or_alley: "ซ.ทดสอบ 5",
      subdistrict: "คลองเตย",
      district: "เขตคลองเตย",
      province: "กทม",
      postal_code: "10110",
    },
    datetime: [
      {
        text_span: "พรุ่งนี้ 10 โมง",
        type: "POINT",
        iso_value: "2026-12-03T10:00:00+07:00",
        precision: "exact",
      },
    ],
  },
  trace: [
    {
      step: 1,
      node: "ducker_address",
      status: "ok",
      latency_ms: 6.32,
      fallback_used: false,
      text_changed: false,
      error: null,
    },
    {
      step: 2,
      node: "ducker_time",
      status: "ok",
      latency_ms: 3.95,
      fallback_used: false,
      text_changed: false,
      error: null,
    },
    {
      step: 3,
      node: "ducker_pii",
      status: "ok",
      latency_ms: 50.41,
      fallback_used: false,
      text_changed: true,
      error: null,
    },
  ],
};
