from app.schemas import PresetInfo, PresetSample, StepConfig

PRESETS: list[PresetInfo] = [
    PresetInfo(
        preset_id="order_extraction",
        title="Order Extraction",
        description="สกัดที่อยู่และวันเวลา ก่อนปิดบังข้อมูลส่วนบุคคล (PDPA) เพื่อสาธิตผลของการจัดลำดับโหนด",
        rag_stage=["structure", "protect"],
        status="ready",
        steps=[
            StepConfig(node="ducker_address", enabled=True, config={}),
            StepConfig(node="ducker_time", enabled=True, config={}),
            StepConfig(node="ducker_pii", enabled=True, config={"mask_mode": "tag"}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: คำสั่งซื้อมาตรฐาน",
                input_text=(
                    "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
                    "เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง"
                ),
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: ที่อยู่ย่อไม่มีซอย (อาจสกัดไม่ครบ)",
                input_text="ส่ง คุณทดสอบ 123 ถ.สุขุมวิท กทม 10110 โทร 080-000-0002",
                note="หมายเหตุ: ข้อความที่ไม่มีรูปแบบ ซ./แขวง/เขต ชัดเจน อาจทำให้โหนดสกัดที่อยู่ได้บางส่วน",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: ทดสอบสลับลำดับ PII ก่อน Address",
                input_text=(
                    "จัดส่ง คุณสมมติ ทดสอบ 88/2 ซ.ตัวอย่าง 1 แขวงลุมพินี "
                    "เขตปทุมวัน กทม 10330 โทร 080-000-0003"
                ),
            ),
        ],
    ),
    PresetInfo(
        preset_id="pdpa_masking",
        title="PDPA Masking",
        description="ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทยก่อนส่งต่อเข้า LLM หรือระบบจัดเก็บ",
        rag_stage=["protect"],
        status="ready",
        steps=[
            StepConfig(node="ducker_pii", enabled=True, config={"mask_mode": "tag"}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: ข้อความแชทที่มีชื่อและเบอร์โทร",
                input_text="ติดต่อ คุณสมมติ ทดสอบ เบอร์ 080-000-0004 เพื่อยืนยันออเดอร์",
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: ข้อความไม่มีข้อมูลส่วนบุคคล",
                input_text="ขอสอบถามราคาสินค้าและระยะเวลาจัดส่งครับ",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: ข้อมูลปนกันหลายประเภท",
                input_text=(
                    "คุณสมมติ อยู่ 10/5 ซ.จำลอง 2 แขวงบางรัก เขตบางรัก กทม 10500 "
                    "โทร 080-000-0005"
                ),
            ),
        ],
    ),
    PresetInfo(
        preset_id="rag_ready",
        title="RAG Ready",
        description="ปิดบังข้อมูลลับก่อนหั่นเอกสารเป็น Chunks พร้อมเข้า Vector DB",
        rag_stage=["protect", "chunk"],
        status="unavailable",
        steps=[
            StepConfig(node="ducker_pii", enabled=True, config={"mask_mode": "tag"}),
            StepConfig(node="ducker_chunk", enabled=True, config={}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: เอกสารสัญญาที่มีข้อมูลส่วนบุคคล",
                input_text="คู่สัญญา คุณสมมติ ทดสอบ โทร 080-000-0006 ตกลงรับเงื่อนไขข้อ 1",
            ),
        ],
    ),
    PresetInfo(
        preset_id="full_rag_prep",
        title="Full RAG Prep",
        description="ซ่อมคำเพี้ยนจาก OCR ปิดบัง PII และหั่นเอกสารสำหรับ RAG",
        rag_stage=["ingest", "protect", "chunk"],
        status="unavailable",
        steps=[
            StepConfig(node="ducker_ocr", enabled=True, config={}),
            StepConfig(node="ducker_pii", enabled=True, config={"mask_mode": "tag"}),
            StepConfig(node="ducker_chunk", enabled=True, config={}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: เอกสารสแกนที่มีคำเพี้ยน",
                input_text="ใบกำกัขภาษี คุณสมมติ ทดสอบ โทร 080-000-0007",
            ),
        ],
    ),
    PresetInfo(
        preset_id="query_prep",
        title="Query Prep",
        description="แก้พิมพ์ผิดและลืมเปลี่ยนแป้นเกษมณีก่อนค้นหาใน Vector DB",
        rag_stage=["query"],
        status="unavailable",
        steps=[
            StepConfig(node="ducker_query", enabled=True, config={}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: ลืมเปลี่ยนภาษาแป้นพิมพ์",
                input_text="lklk",
            ),
        ],
    ),
]
