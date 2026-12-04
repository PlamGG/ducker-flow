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
                label="ข้อมูลสมมติ: คำสั่งซื้อต่างจังหวัด + เวลานัดรับ",
                input_text=(
                    "ส่งพัสดุให้ คุณวราภรณ์ สุขใจ 88/19 ม.4 ต.สุเทพ อ.เมืองเชียงใหม่ "
                    "จ.เชียงใหม่ 50200 โทร 089-765-4321 นัดรับพรุ่งนี้ 10 โมงเช้า"
                ),
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: ที่อยู่ย่อไม่มีคำนำหน้าซอย/เขต + ช่วงเวลา",
                input_text=(
                    "ฝากส่ง คุณทดสอบ พัสดุ 123 ถ.สุขุมวิท คลองเตย กทม 10110 "
                    "โทร 080-000-0002 วันที่ 12/12/2569 ช่วง 10:00-12:00 น."
                ),
                note="หมายเหตุ: ที่อยู่แบบย่อและช่วงเวลาแบบขีด (10:00-12:00) อาจสกัดได้เพียงบางส่วน",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: ทดสอบสลับลำดับ PII ก่อน Address/Time",
                input_text=(
                    "จัดส่ง คุณสมชาย รักไทย 55/3 ซ.ลาดพร้าว 101 แขวงคลองจั่น "
                    "เขตบางกะปิ กทม. 10240 โทร 086-555-1234 นัดส่งพรุ่งนี้บ่าย 2 โมง"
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
                label="ข้อมูลสมมติ: ยืนยันตัวตนและบัญชีครบ 6 ประเภท PII",
                input_text=(
                    "ยืนยันตัวตน คุณสมชาย ใจดี โทร 081-234-5678 อีเมล somchai@mail.com "
                    "เลขบัตร 1100700001234 บัญชี กสิกรไทย 1234567890"
                ),
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: เลขบัตรมีขีด + ธนาคารย่อ + ตัวเลขปะปน",
                input_text=(
                    "ออเดอร์ #ORD-2569 ยอด 1,490 บาท โอนเข้า ธ.ไทยพาณิชย์ เลขที่ 401-2-34567-8 "
                    "ชื่อบัญชี นางสาวสุดา รักดี อีเมล suda.r@company.co.th บัตร ปชช 1-1007-00001-23-4"
                ),
                note="หมายเหตุ: ตัวเลขหลายรูปแบบติดกันและคำย่อธนาคารอาจทำให้โมเดลสับสนระหว่างเลขบัญชีกับเลขบัตร",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: ข้อมูลปนกันหลายประเภทพร้อมที่อยู่",
                input_text=(
                    "คุณกมลชนก ทดสอบ อยู่ 99/1 ซ.อารีย์ 5 แขวงพญาไท เขตพญาไท กทม 10400 "
                    "โทร 080-000-0005 อีเมล demo@mail.com"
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
                label="ข้อมูลสมมติ: เอกสารนโยบายที่มี PII และหลายหัวข้อ",
                input_text=(
                    "# นโยบายการคืนสินค้า\n"
                    "ลูกค้า คุณสมชาย ใจดี โทร 081-234-5678 อีเมล somchai@mail.com "
                    "สามารถขอคืนสินค้าได้ภายใน 14 วันนับจากวันที่ได้รับพัสดุ "
                    "โดยสินค้าต้องอยู่ในสภาพสมบูรณ์พร้อมใบเสร็จ\n\n"
                    "## ขั้นตอนการติดต่อเจ้าหน้าที่\n"
                    "กรุณาแจ้งหมายเลขคำสั่งซื้อพร้อมแนบภาพถ่ายสินค้าที่เสียหายส่งมาที่ฝ่ายบริการลูกค้า "
                    "ในเวลาทำการ 09:00-18:00 น. เพื่อออกเลขพัสดุส่งคืน"
                ),
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: เอกสารมีตาราง Markdown",
                input_text=(
                    "# ตารางค่าธรรมเนียมและระยะเวลาคืนเงิน\n"
                    "| ช่องทาง | ระยะเวลา | ค่าธรรมเนียม |\n"
                    "| :--- | :---: | ---: |\n"
                    "| โอนผ่านธนาคาร | 3-5 วันทำการ | ฟรี |\n"
                    "| บัตรเครดิต | 7-14 วันทำการ | ฟรี |"
                ),
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: สลับหั่นก่อนปกปิด PII",
                input_text=(
                    "ผู้เช่า คุณสมมติ ทดสอบ 99/1 ซ.ตัวอย่าง 5 แขวงคลองเตย เขตคลองเตย กทม 10110 "
                    "โทร 080-000-0006 ตกลงเช่าพื้นที่สำนักงานระยะเวลา 12 เดือน"
                ),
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
                label="ข้อมูลสมมติ: เอกสารสแกนหลายย่อหน้าที่มีคำเพี้ยน + PII",
                input_text=(
                    "ท ี่สำนักงานใหญ่ คุณสมชาย ใจดี โทร 081-234-5678 "
                    "ได ้รับช ําระเงิน ฯ จ ํานวน 4,500 บาท เรียบร ้อยแล ้ว\n\n"
                    "ฝ่ายบัญชีจะจัดส่งใบเสร็จรับเงินฉบับจริงให้ภายใน 3 วันทำการ"
                ),
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: สระลอยปนตัวเลขการเงินและวันที่",
                input_text=(
                    "ส ัญญาเช ่าเลขท ี่ 2569/08 ร ะบุค ่ามัดจ ํา 12,000 บาท "
                    "ก ําหนดจ ่ายทุกวันท ี่ 5 ของเดือน"
                ),
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: ซ่อมสระก่อนตรวจจับ PII",
                input_text=(
                    "คุณสมมติ ท ี่อยู่ 99/1 ซ.ทดสอบ 5 แขวงคลองเตย เขตคลองเตย "
                    "กทม 10110 โทร 080-000-0007"
                ),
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
                input_text="Lk]k",
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: พิมพ์ภาษาไทยปนคำค้นอังกฤษ (fastapi api)",
                input_text="ดฟหะฟยร api",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: คำค้นภาษาไทยปกติ",
                input_text="ขนส่งด่วน กรุงเทพ",
            ),
        ],
    ),
    PresetInfo(
        preset_id="sku_extraction",
        title="SKU Extraction",
        description="สกัดคุณลักษณะสินค้าอีคอมเมิร์ซภาษาไทยและแปลงหน่วยนับเป็นมาตรฐาน",
        rag_stage=["structure"],
        status="unavailable",
        steps=[
            StepConfig(node="ducker_sku", enabled=True, config={}),
        ],
        samples=[
            PresetSample(
                kind="happy",
                label="ข้อมูลสมมติ: สินค้าแฟชั่นครบแบรนด์-สี-ไซส์-วัสดุ-แพ็ค",
                input_text="เสื้อยืด Uniqlo คอตตอน 100% สีดำ ไซส์ XL ผู้ชาย แพ็ค 3 ตัว",
            ),
            PresetSample(
                kind="edge",
                label="ข้อมูลสมมติ: สินค้าขนาด 3 มิติและหน่วยซ้อน",
                input_text="กล่องเก็บของพลาสติก PP ขนาด 30x40x25 cm สีขาว แพ็ค 2 กล่อง",
            ),
            PresetSample(
                kind="order-sensitive",
                label="ข้อมูลสมมติ: สินค้ากีฬาและเพศผู้ใช้งาน",
                input_text="Adidas รองเท้าวิ่ง สีน้ำเงินเข้ม ไซส์ L สำหรับผู้หญิง 1 คู่",
            ),
        ],
    ),
]
