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
    version: "4df6b1c",
    model: "none",
    status: "ready",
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
          "ส่งพัสดุให้ คุณวราภรณ์ สุขใจ 88/19 ม.4 ต.สุเทพ อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50200 โทร 089-765-4321 นัดรับพรุ่งนี้ 10 โมง",
      },
      {
        kind: "edge",
        label: "ข้อมูลสมมติ: ที่อยู่ย่อไม่มีคำนำหน้าซอย/เขต + ช่วงเวลา",
        input_text:
          "ฝากส่ง คุณทดสอบ พัสดุ 123 ถ.สุขุมวิท คลองเตย กทม 10110 โทร 080-000-0002 วันที่ 12/12/2569 ช่วง 10:00-12:00 น.",
        note: "หมายเหตุ: ที่อยู่แบบย่อและช่วงเวลาแบบขีด (10:00-12:00) อาจสกัดได้เพียงบางส่วน",
      },
      {
        kind: "order-sensitive",
        label: "ข้อมูลสมมติ: ทดสอบสลับลำดับ PII ก่อน Address/Time",
        input_text:
          "จัดส่ง คุณสมชาย รักไทย 55/3 ซ.ลาดพร้าว 101 แขวงคลองจั่น เขตบางกะปิ กทม. 10240 โทร 086-555-1234 นัดส่งพรุ่งนี้บ่าย 2 โมง",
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
      {
        kind: "edge",
        label: "ข้อมูลสมมติ: เลขบัตรมีขีด + ธนาคารย่อ + ตัวเลขปะปน",
        input_text:
          "ออเดอร์ #ORD-2569 ยอด 1,490 บาท โอนเข้า ธ.ไทยพาณิชย์ เลขที่ 401-2-34567-8 ชื่อบัญชี นางสาวสุดา รักดี อีเมล suda.r@company.co.th บัตร ปชช 1-1007-00001-23-4",
        note: "หมายเหตุ: ตัวเลขหลายรูปแบบติดกันและคำย่อธนาคารอาจทำให้โมเดลสับสนระหว่างเลขบัญชีกับเลขบัตร",
      },
      {
        kind: "order-sensitive",
        label: "ข้อมูลสมมติ: ข้อมูลปนกันหลายประเภทพร้อมที่อยู่",
        input_text:
          "คุณกมลชนก ทดสอบ อยู่ 99/1 ซ.อารีย์ 5 แขวงพญาไท เขตพญาไท กทม 10400 โทร 080-000-0005 อีเมล demo@mail.com",
      },
    ],
  },
  {
    preset_id: "rag_ready",
    title: "RAG Ready",
    description: "ปิดบังข้อมูลลับก่อนหั่นเอกสารเป็น Chunks พร้อมเข้า Vector DB",
    rag_stage: ["protect", "chunk"],
    status: "ready",
    steps: [
      { node: "ducker_pii", enabled: true, config: { mask_mode: "tag" } },
      { node: "ducker_chunk", enabled: true, config: {} },
    ],
    samples: [
      {
        kind: "happy",
        label: "ข้อมูลสมมติ: เอกสารนโยบายที่มี PII และหลายหัวข้อ",
        input_text:
          "# นโยบายการคืนสินค้า\nลูกค้า คุณสมชาย ใจดี โทร 081-234-5678 อีเมล somchai@mail.com สามารถขอคืนสินค้าได้ภายใน 14 วันนับจากวันที่ได้รับพัสดุ โดยสินค้าต้องอยู่ในสภาพสมบูรณ์พร้อมใบเสร็จ\n\n## ขั้นตอนการติดต่อเจ้าหน้าที่\nกรุณาแจ้งหมายเลขคำสั่งซื้อพร้อมแนบภาพถ่ายสินค้าที่เสียหายส่งมาที่ฝ่ายบริการลูกค้า ในเวลาทำการ 09:00-18:00 น. เพื่อออกเลขพัสดุส่งคืน",
      },
      {
        kind: "edge",
        label: "ข้อมูลสมมติ: เอกสารมีตาราง Markdown",
        input_text:
          "# ตารางค่าธรรมเนียมและระยะเวลาคืนเงิน\n| ช่องทาง | ระยะเวลา | ค่าธรรมเนียม |\n| :--- | :---: | ---: |\n| โอนผ่านธนาคาร | 3-5 วันทำการ | ฟรี |\n| บัตรเครดิต | 7-14 วันทำการ | ฟรี |",
      },
      {
        kind: "order-sensitive",
        label: "ข้อมูลสมมติ: สลับหั่นก่อนปกปิด PII",
        input_text:
          "ผู้เช่า คุณสมชาย ใจดี 99/1 ซ.ตัวอย่าง 5 แขวงคลองเตย เขตคลองเตย กทม 10110 โทร 080-000-0006 ตกลงเช่าพื้นที่สำนักงานระยะเวลา 12 เดือน",
      },
    ],
  },
];

export const STATIC_PRECOMPUTED_RESPONSE: PipelineRunResponse = {
  request_id: "df_static_preview",
  total_latency_ms: 14.95,
  raw_input_text:
    "ส่งพัสดุให้ คุณวราภรณ์ สุขใจ 88/19 ม.4 ต.สุเทพ อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50200 โทร 089-765-4321 นัดรับพรุ่งนี้ 10 โมง",
  current_text:
    "ส่งพัสดุให้ [NAME] [ADDRESS] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง",
  final_text:
    "ส่งพัสดุให้ [NAME] [ADDRESS] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง",
  chunks: [],
  extracted: {
    pii: [
      { type: "NAME", span: "คุณวราภรณ์ สุขใจ" },
      {
        type: "ADDRESS",
        span: "88/19 ม.4 ต.สุเทพ อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50200",
      },
      { type: "PHONE", span: "089-765-4321" },
    ],
    sku: {},
    address: {
      recipient: "คุณวราภรณ์",
      house_no: "88/19",
      village_no: "ม.4",
      subdistrict: "ต.สุเทพ",
      district: "อ.เมืองเชียงใหม่",
      province: "จ.เชียงใหม่",
      postal_code: "50200",
      phone_number: "089-765-4321",
    },
    datetime: [
      {
        text_span: "พรุ่งนี้ 10 โมง",
        type: "POINT",
        iso_value: "2026-12-07T10:00:00+07:00",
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
