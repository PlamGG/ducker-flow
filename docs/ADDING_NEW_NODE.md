# คู่มือการเพิ่มโหนดใหม่ใน DuckerFlow (`ADDING_NEW_NODE.md`)

ทำตาม 4 ขั้นตอนด้านล่างเพื่อนำโมดูลใหม่เข้ามาเสียบใน DuckerFlow:

## 1. เพิ่ม Node ID ใน Schema
เปิด `backend/app/schemas.py` แล้วตรวจสอบว่า `node_id` ใหม่อยู่ใน `VALID_NODE_IDS` (เช่น `"ducker_chunk"`).

## 2. สร้าง Adapter สืบทอดจาก `BaseNodeAdapter`
สร้างไฟล์ `backend/app/adapters/ducker_<name>.py` โดย:
* ระบุ metadata บังคับ:
  * `node_id`: ชื่อโหนด (ตรงกับ `VALID_NODE_IDS`)
  * `rag_stage`: 1 ใน `"ingest" | "protect" | "structure" | "chunk" | "query"`
  * `version`: HF revision (สำหรับโหนดที่มีโมเดล) หรือ commit/tag ของโค้ด (สำหรับ Zero-ML)
  * `model`: ชื่อโมเดล หรือ `"none"`
  * `status`: `"ready"`
* Implement `async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope`:
  * **ต้องอ่านข้อความจาก `envelope.current_text`** (ห้ามอ่าน `raw_input_text` เพื่อให้ Order Sensitivity ทำงานถูกต้อง)
  * อัปเดต `envelope.current_text` (ถ้าโหนดแก้ข้อความ) หรือเติม `envelope.chunks` / `envelope.extracted`

## 3. ลงทะเบียนใน `backend/app/registry.py`
* เพิ่ม `Mock<Name>Adapter` สำหรับโหมด `DUCKER_USE_MOCK=true`
* เชื่อม `<Name>Adapter` ตัวจริงในโหมด `DUCKER_USE_MOCK=false` (ครอบ `try/except` เพื่อให้ degrade เป็น `UnavailableAdapter` ได้หากโหลดไม่สำเร็จ)

## 4. เพิ่ม Test และตรวจสอบ
1. อัปเดต `backend/tests/test_integration.py` (ตรวจ `status == "ready"`, `rag_stage` ถูกต้อง)
2. เพิ่มเทสต์โมเดลจริงใน `backend/tests/test_smoke_release.py`
3. รันตรวจสอบ:
   ```bash
   cd backend
   ruff check app tests scripts
   pytest tests/test_integration.py tests/test_presets.py -v
   ```
