# DuckerFlow — Implementation Pipeline & Progress Tracker

> **กฎการทำงาน:**
> 1. ทำให้ท่อรัน end-to-end ผ่านก่อนเสมอ แล้วค่อยเพิ่มของจริงทีละชิ้น
> 2. ห้ามเพิ่มฟีเจอร์นอกขอบเขต (ไม่มี login, ไม่มี DB, ไม่โฮสต์ OCR engine/Vector DB/LLM)
> 3. หากมีเรื่องไม่ชัดให้ถามก่อนเดา
> 4. หยุดรายงานผลหลังจบแต่ละขั้น

## ตารางสรุปสถานะรวม (Status Overview)

| ขั้นตอน | สถานะ | ผลลัพธ์หลัก / ตัวเลขที่ Verified |
| :--- | :---: | :--- |
| **ขั้นที่ 0 — Export ONNX `ducker_pii`** | `Done` | `onnx/model_int8.onnx` 100.68 MB, Span F1 `0.9954`, P95 `252.47 ms`, pin rev `fccf4757e95b7b08fa874c29d30f7ce482a2a8ba` |
| **ขั้นที่ 1 — Skeleton + Mock + CI** | `Done` | `schemas.py`, `adapters/base.py`, `registry.py` (7 โหนด), `main.py`, mock adapters, CI (`ruff` + `pytest` 5/5 ผ่าน) |
| **ขั้นที่ 2 — โหนดจริงทีละตัว (3 โหนดแรก)** | `Done` | `ducker_pii` `66.47 ms`, `ducker_time` `3.90 ms`, `ducker_address` `6.11 ms`, ท่อรวม 3 โหนด `109.12 ms`, Concurrency `15/15` |
| **ขั้นที่ 3A — Self-Hosted Docker & CI** | `Done` | `Dockerfile` (Python 3.11-slim, UID 1000, port `7860`), `docker-compose.yml`, `.env.example`, `dependabot.yml`, `docker-build` CI |
| **ขั้นที่ 3B — Vercel Services Config & Pre-fetch Build** | `Done` | ลบไฟล์ HF Spaces, เพิ่ม `.vercelignore`, `[tool.vercel]`, `prefetch_models.py` (`100.68 MB`), `ducker_pii` `50.41 ms`, 3-node `111.05 ms` |
| **ขั้นที่ 4 — Frontend (Next.js + Tailwind)** | `Done` | แยก 2 โปรเจกต์ Vercel (`ducker-flow.vercel.app` + `ducker-flow-api.vercel.app`), Stitch Studio UI + Mobile Touch UX, `modules.ts`/`stages.ts` + `released` flag, E2E Live ผ่าน |
| **ขั้นที่ 5 — เอกสาร & เดโม** | `Done` | Hub `README.md` (Ecosystem table, License แยกโปรเจกต์, Single-node API) + Backend `GET /` Status & `/docs` + `POST /v1/nodes/{node_id}/run` + `docs/ADDING_NEW_NODE.md` |
| **ขั้นที่ 6 — ทดสอบขยายระบบ (โหนดที่ 4)** | `Done` | เปิดใช้ `ducker_chunk` (`Thai-RAG-Clause-Chunker`, pin `4df6b1c`, `rag_stage: chunk`, `model: none`) + เปิด Preset 3 `RAG Ready` (`ducker_pii → ducker_chunk`) |
| **ขั้นที่ 7 — Hardening, Security & Dynamic Sync** | `Done` | `ducker_pii` BIO healing + Sliding Window (`3,000` chars) + `mask_mode`, Public API Security Scrub (`Coming soon`), Dynamic `NodeCatalogMeta`, `pytest` 13/13 ผ่าน |
| **ขั้นที่ 8 — เปิดใช้งานโหนดที่ 5 (`ducker_ocr`)** | `Done` | เปิดใช้ `ducker_ocr` (`Thai-OCR-Error-Restorer`, Tier 1 Rule-based Normalizer, `rag_stage: ingest`) + Preset `Full RAG Prep` (`ducker_ocr → ducker_pii → ducker_chunk`), `pytest` 13/13 ผ่าน |

---

## รายละเอียดเช็กลิสต์แต่ละขั้น

* [x] **ขั้นที่ 0 — Export ONNX `ducker_pii`:** สำเร็จ (`100.68 MB`, Span F1 `0.9954`, P95 `252.47 ms`, pin rev `fccf4757e95b7b08fa874c29d30f7ce482a2a8ba`)
* [x] **ขั้นที่ 1 — Skeleton + Mock + CI:** สำเร็จ (`schemas.py`, `adapters/base.py`, `registry.py` 7 โหนด + `rag_stage`/`version`/`model`, `main.py`, mock adapters, CI; `ruff` + `pytest` ผ่าน)
* [x] **ขั้นที่ 2 — โหนดจริงทีละตัว (3 โหนดแรก):** สำเร็จ (`ducker_pii` `66.47 ms`, `ducker_time` `3.90 ms`, `ducker_address` `6.11 ms`, ท่อรวม 3 โหนด warm latency `109.12 ms`, Concurrency `15/15`, Preset Regression & Order Sensitivity ผ่าน)
* [x] **ขั้นที่ 3A — Self-Hosted Docker & CI:** สำเร็จ (`Dockerfile` Python 3.11-slim UID 1000 port `7860`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `dependabot.yml`, และ `docker-build` container smoke test ใน `ci.yml`)
* [x] **ขั้นที่ 3B — Vercel Services Config & Pre-fetch Build:** ลบไฟล์ HF Spaces (`backend/README.md`, `deploy-hf.yml`, `keepalive.yml`), เพิ่ม `.vercelignore`, `[tool.vercel]` ใน `pyproject.toml`, `backend/scripts/prefetch_models.py`, ปรับ `ducker_pii.py` & `main.py` รองรับ local cache `/tmp`, ตั้ง `ORT_INTRA_OP_THREADS=1` *(Verified: `ruff` ผ่าน, Mock CI 6/6, Smoke 6/6: `ducker_pii` `50.41 ms`, 3-node `111.05 ms`)*
* [x] **ขั้นที่ 4 — Frontend (Next.js + Tailwind — Stitch Studio UI):** หน้าเดียว Playground (`ducker-flow.vercel.app` + `ducker-flow-api.vercel.app`) → `RagMap` (แผงเลโก้ + ถาดชิ้นส่วน + Mobile Touch/พับถาด) → Zone 2 (Waterfall + Entities + Diff + Swap) → Zone 3 (General/Dev Export + Chroma/Qdrant) → Footer Module Catalog (`modules.ts`/`stages.ts` + dynamic sync) + LEGO Duck Favicon & Header Animations
* [x] **ขั้นที่ 5 — เอกสาร, API Status & Hub:** ปรับ `README.md` เป็น DuckerFlow Ecosystem Hub + แยก License รายโปรเจกต์, เพิ่ม Backend `GET /` HTML Status Page (แสดงเฉพาะโหนด `ready`), Swagger UI (`/docs`) examples, และ `POST /v1/nodes/{node_id}/run` พร้อม `docs/ADDING_NEW_NODE.md`
* [x] **ขั้นที่ 6 — ทดสอบขยายระบบ (โหนดที่ 4):** เปิดใช้งาน `ducker_chunk` (`Thai-RAG-Clause-Chunker`, CPU-only, pin `4df6b1c`, `rag_stage: chunk`) พร้อม Preset 3 `RAG Ready` (`ducker_pii` → `ducker_chunk`) และเพิ่ม License `Apache-2.0` ใน `README.md` *(ส่วนอีก 3 โหนดที่เหลือคงสถานะ `Coming soon` จนกว่าจะปล่อยจริง)*
* [x] **ขั้นที่ 7 — Hardening, Security & Dynamic Sync:** แก้ `ducker_pii` (Subword BIO healing, Sliding Window ครอบคลุม `3,000` ตัวอักษร, รองรับ `mask_mode`), ป้องกันการเปิดเผยรายละเอียด/samples ของโหนดที่ยังไม่ปล่อยบน Public API & UI, รองรับ Backend-driven `NodeCatalogMeta` และ isolation เทส (`ruff` ผ่าน, `pytest` รวม **13/13** ผ่าน, `next build` ผ่าน)
* [x] **ขั้นที่ 8 — เปิดใช้งานโหนดที่ 5 (`ducker_ocr`):** เปิดใช้งาน `ducker_ocr` (`Thai-OCR-Error-Restorer`, Tier 1 Rule-based Normalizer, `rag_stage: ingest`) พร้อม Preset `Full RAG Prep` (`ducker_ocr → ducker_pii → ducker_chunk`) และอัปเดต `README.md` *(เหลือรอปล่อย 2 โหนด: `ducker_sku`, `ducker_query`)*
