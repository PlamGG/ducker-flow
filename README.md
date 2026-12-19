# DuckerFlow

[![DuckerFlow CI](https://github.com/PlamGG/ducker-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/PlamGG/ducker-flow/actions/workflows/ci.yml)

**DuckerFlow** is the central **Hub and Data Preparation Layer** for modular Thai NLP before RAG. It connects independent Thai NLP engines into one unified pipeline (up to `3,000` characters per request) returning standardized JSON and clean text ready for Embedding / Vector DB ingestion. It is **not** an end-to-end RAG system and does **not** host an OCR engine, Embedding model, Vector DB, or LLM.

* **Live Studio (Web UI):** https://ducker-flow.vercel.app/
* **Backend API (Status & Swagger UI):** https://ducker-flow-api.vercel.app/ ([`/docs`](https://ducker-flow-api.vercel.app/docs) · [`/v1/health`](https://ducker-flow-api.vercel.app/v1/health))
* **Hub Repository:** https://github.com/PlamGG/ducker-flow

---

## DuckerFlow Ecosystem Hub

All 7 Thai NLP modules in the DuckerFlow pipeline, ordered from document ingestion to query preparation. Links are published only for released projects.

| Stage | Project & Node ID | What It Does | Demo Status | Repo | Model (HF) | Dataset (HF) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `ingest` | **Thai-OCR-Error-Restorer**<br/>`ducker_ocr` | Restores Thai OCR errors (Demo: Tier 1 Rule-based `<0.1ms`; Full: ByT5 INT8) with `100%` numeric safety | 🟢 Live in Demo | [GitHub](https://github.com/PlamGG/Thai-OCR-Error-Restorer) | [Model](https://huggingface.co/DuckerMaster/DuckerOCR-Thai-Restore) | [Dataset](https://huggingface.co/datasets/DuckerMaster/Thai-OCR-Error) |
| `protect` | **DuckerPII-Thai-Base**<br/>`ducker_pii` | Masks 7 Thai PII types (`NAME`, `PHONE`, `EMAIL`, `ADDRESS`, `ID_CARD`, `BANK`, `BANK_ACC`) using ONNX INT8 (`100.68 MB`, `tag`/`redact`/`block`) | 🟢 Live in Demo | [GitHub](https://github.com/PlamGG/DuckerPII-Thai-Gateway) | [Model](https://huggingface.co/DuckerMaster/DuckerPII-Thai-Base) | [Dataset](https://huggingface.co/datasets/DuckerMaster/Thai-PII-Synthetic) |
| `structure` | **Thai-Address-Component-Parser**<br/>`ducker_address` | 5-stage Thai address parser (Regex + GeoThai Trie + CRF) into house no., subdistrict, district, province, postcode | 🟢 Live in Demo | [GitHub](https://github.com/PlamGG/Thai-Address-Component-Parser) | [Model](https://huggingface.co/DuckerMaster/DuckerAddress-Parse-Thai-Base) | [Dataset](https://huggingface.co/datasets/DuckerMaster/Thai-Unstructured-Address-Parsing) |
| `structure` | **Thai-Temporal-Normalizer**<br/>`ducker_time` | Rule-based normalizer for colloquial Thai dates/times (6-hour clock, BE years, relative days) to ISO-8601 | 🟢 Live in Demo | [GitHub](https://github.com/PlamGG/Thai-Temporal-Normalizer) | [Model](https://huggingface.co/DuckerMaster/DuckerTime-Normalize-Thai) | [Dataset](https://huggingface.co/datasets/DuckerMaster/Thai-Natural-DateTime-Dataset) |
| `structure` | **Thai-Ecommerce-SKU-Parser**<br/>`ducker_sku` | Extracts 7 Thai product attributes and normalizes composite units (`Regex` + `WangchanBERTa INT8`) | ⏳ Coming soon | Coming soon | Coming soon | Coming soon |
| `chunk` | **Thai-RAG-Clause-Chunker**<br/>`ducker_chunk` | CPU-only Thai RAG chunker (`no LLM/GPU`): repairs PDF noise, preserves Markdown tables, outputs `page_range` | 🟢 Live in Demo | [GitHub](https://github.com/PlamGG/Thai-RAG-Clause-Chunker) | — | — |
| `query` | **Thai-Query-Autocomplete-Engine**<br/>`ducker_query` | Autocomplete, Kasemanee keyboard-layout fix, spelling correction & RAG query rewriting (`Trie <10ms` + GGUF) | ⏳ Coming soon | Coming soon | Coming soon | Coming soon |

### Which Module Should I Use?
* **Need PDPA compliance before storing/embedding?** → `ducker_pii`
* **Need structured Thai address fields (`subdistrict`, `district`, `province`, `postcode`)?** → `ducker_address` (run **before** `ducker_pii` so `[ADDRESS]` masking does not hide fields)
* **Need Thai natural dates/times normalized to `ISO-8601`?** → `ducker_time`
* **Need Thai RAG clause chunking with preserved headings & Markdown tables?** → `ducker_chunk` (run **after** `ducker_pii` for PDPA-safe chunks)

---

## Architecture (RAG Map)

```mermaid
flowchart LR
    RAW["Raw docs"] --> OCR["OCR engine<br/>(Not hosted in demo)"]
    OCR --> DF
    USR["User Query"] --> QRY
    subgraph DF["DuckerFlow — Data Preparation Layer"]
        direction LR
        ING["Ingest<br/>ducker_ocr"]
        PRO["Protect<br/>ducker_pii"]
        STR["Structure<br/>address / time / sku"]
        CHK["Chunk<br/>ducker_chunk"]
        QRY["Query<br/>ducker_query (Coming soon)"]
        ING --> PRO --> STR --> CHK
    end
    CHK --> VDB["Vector DB<br/>(Not hosted in demo)"]
    QRY --> VDB
    VDB --> LLM["LLM<br/>(Not hosted in demo)"]
```

---

## Quick Example

```python
import requests

res = requests.post(
    "https://ducker-flow-api.vercel.app/v1/pipeline/run",
    json={
        "input_text": "ติดต่อ คุณสมมติ ใจดี โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง",
        "steps": [
            {"node": "ducker_address", "enabled": True, "config": {}},
            {"node": "ducker_time", "enabled": True, "config": {"reference_time": "2026-12-02T10:00:00+07:00"}},
            {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
        ],
    },
    timeout=15,
).json()

print(res["final_text"])
# ติดต่อ [NAME] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง
```

---

## Benchmark & Latency

Measured on Windows CPU (`Python 3.12.8`, `onnxruntime==1.20.1`, `ORT_INTRA_OP_THREADS=2`, `python-crfsuite==0.9.11`) via `backend/tests/test_smoke_release.py` (synthetic Thai inputs, warm requests):

| Target | Warm Latency | Notes |
| :--- | :--- | :--- |
| `ducker_pii` (ONNX INT8) | `50.41 ms` | Span F1 `0.9954` vs PyTorch FP32 `0.9969` (`-0.15%` drop) on 2,000 synthetic test samples |
| `ducker_time` (Grammar) | `3.95 ms` | Deterministic with `reference_time` |
| `ducker_address` (CRF) | `6.32 ms` | Bundled native `.crfsuite` (no `pickle`) |
| **3-node pipeline** (`address → time → pii`) | **`111.05 ms`** | **15/15** concurrent requests passed without error/OOM |

---

## Examples

### 1. Order Extraction (`ducker_address → ducker_time → ducker_pii`)
* **Input:** `ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง`
* **Output (`final_text`):** `ส่งสินค้าให้ [NAME] [ADDRESS] โทร [PHONE] นัดรับพรุ่งนี้ 10 โมง`
* **Order Sensitivity:** Running `ducker_pii` before `ducker_address` masks the address span first, reducing or emptying `extracted.address`.

### 2. Imperfect / Edge Case (Abbreviated Address)
* **Input:** `ส่ง คุณทดสอบ 123 ถ.สุขุมวิท กทม 10110 โทร 080-000-0002`
* **Behavior:** Without explicit `ซ.` / `แขวง` / `เขต` markers, `ducker_address` may extract partial fields only.

---

## Usage

### 1. Vector DB Handoff (Chroma)

```python
import chromadb
import requests

res = requests.post(
    "https://ducker-flow-api.vercel.app/v1/pipeline/run",
    json={
        "input_text": "ติดต่อ คุณสมมติ ใจดี โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง",
        "steps": [
            {"node": "ducker_address", "enabled": True, "config": {}},
            {"node": "ducker_time", "enabled": True, "config": {}},
            {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
        ],
    },
    timeout=15,
).json()

client = chromadb.Client()
collection = client.get_or_create_collection("thai_docs")
collection.add(
    documents=[res["final_text"]],
    metadatas=[{"request_id": res["request_id"]}],
    ids=[res["request_id"]],
)
```

For **Qdrant**, see [Qdrant Python Quickstart](https://qdrant.tech/documentation/quickstart/).

### 2. Single-Node Direct Endpoint

Run any individual node directly via `POST /v1/nodes/{node_id}/run` (or inspect all schemas interactively at [`/docs`](https://ducker-flow-api.vercel.app/docs)):

```bash
curl -X POST https://ducker-flow-api.vercel.app/v1/nodes/ducker_pii/run \
  -H "Content-Type: application/json" \
  -d '{"input_text":"ติดต่อ คุณสมมติ ใจดี โทร 080-000-0001","config":{}}'
```

### 3. Self-Hosted (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

Backend health check: `http://localhost:7860/v1/health`

### 4. Local Development

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 7860

# Frontend (in another terminal)
cd frontend
npm install && npm run dev
```

---

## Limitations

* **Input & Step Caps:** Requests are capped at `3,000` characters and `10` pipeline steps (`422` on violation), with a `15s` pipeline timeout and `20/minute` per-IP rate limit (`slowapi`, per-instance in-memory).
* **Long-Text Windowing:** `ducker_pii` processes `416`-token model passes over overlapping `350`-character sliding windows (`stride 250`) so inputs up to the `3,000`-character API cap are scanned without tail truncation.
* **Pending Nodes:** `ducker_sku` and `ducker_query` are registered as `unavailable` (`Coming soon`).
* **Synthetic Evaluation:** All presets and smoke tests use synthetic Thai text; real-world noisy OCR or abbreviated addresses may degrade extraction accuracy.

---

## License

| Component / Project | License |
| :--- | :--- |
| `DuckerFlow` (Orchestrator, Frontend & Adapters) | Apache-2.0 |
| `DuckerPII-Thai-Base` (`ducker_pii`) | Apache-2.0 |
| `Thai-Address-Component-Parser` (`ducker_address`) | Apache-2.0 |
| `Thai-Temporal-Normalizer` (`ducker_time`) | MIT |
| `Thai-RAG-Clause-Chunker` (`ducker_chunk`) | Apache-2.0 |
