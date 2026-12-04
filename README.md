# DuckerFlow

[![DuckerFlow CI](https://github.com/PlamGG/ducker-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/PlamGG/ducker-flow/actions/workflows/ci.yml)

**DuckerFlow** is a modular Thai NLP **data preparation and PDPA guardrail layer** before RAG. It takes raw Thai text (up to 3,000 characters per request), runs configurable pipeline nodes (structure extraction, temporal normalization, PII masking), and returns standardized JSON and clean text ready for Embedding / Vector DB ingestion. It is **not** an end-to-end RAG system and does **not** host an OCR engine, Embedding model, Vector DB, or LLM.

* **Live Demo (Vercel):** https://ducker-flow-86nxg6pak-plams-projects-1216646f.vercel.app/
* **Backend API (Status & Swagger UI):** https://ducker-flow-api.vercel.app/ ([`/docs`](https://ducker-flow-api.vercel.app/docs) · [`/v1/health`](https://ducker-flow-api.vercel.app/v1/health))
* **Repository:** https://github.com/PlamGG/ducker-flow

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

## Architecture (RAG Map)

```mermaid
flowchart LR
    RAW["Raw docs"] --> OCR["OCR engine<br/>(Not hosted in demo)"]
    OCR --> DF
    USR["User Query"] --> QRY
    subgraph DF["DuckerFlow — Data Preparation Layer"]
        direction LR
        ING["Ingest<br/>ducker_ocr (Coming soon)"]
        PRO["Protect<br/>ducker_pii"]
        STR["Structure<br/>address / time / sku"]
        CHK["Chunk<br/>ducker_chunk (Coming soon)"]
        QRY["Query<br/>ducker_query (Coming soon)"]
        ING --> PRO --> STR --> CHK
    end
    CHK --> VDB["Vector DB<br/>(Not hosted in demo)"]
    QRY --> VDB
    VDB --> LLM["LLM<br/>(Not hosted in demo)"]
```

---

## Modules & Registry

| Node ID | `rag_stage` | Model / Engine | Pinned Version | Status |
| :--- | :--- | :--- | :--- | :---: |
| `ducker_pii` | `protect` | [`DuckerMaster/DuckerPII-Thai-Base`](https://huggingface.co/DuckerMaster/DuckerPII-Thai-Base) (`onnx/model_int8.onnx`, 100.68 MB) | `fccf4757e95b7b08fa874c29d30f7ce482a2a8ba` | 🟢 Ready |
| `ducker_time` | `structure` | Rule-based Compositional Grammar (`model: none`) | `2d3fb43` | 🟢 Ready |
| `ducker_address` | `structure` | CRF + GeoThai (`pycrfsuite`, 0.52 MB) | `305d0d3` | 🟢 Ready |
| `ducker_chunk` | `chunk` | Rule-based Clause Chunker (`model: none`) | `pending-step6` | ⏳ Coming soon |
| `ducker_sku` | `structure` | `DuckerMaster/DuckerSKU-Parse-Thai-Base` | `pending` | ⏳ Coming soon |
| `ducker_query` | `query` | Trie + `DuckerMaster/DuckerQuery-0.5B-Thai` | `pending` | ⏳ Coming soon |
| `ducker_ocr` | `ingest` | `DuckerMaster/DuckerOCR-Restore-Thai-Base` | `pending` | ⏳ Coming soon |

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
* **Token Limit:** `ducker_pii` truncates inputs at `416` subword tokens.
* **Pending Nodes:** `ducker_chunk`, `ducker_sku`, `ducker_query`, and `ducker_ocr` are registered as `unavailable` (`Coming soon`).
* **Synthetic Evaluation:** All presets and smoke tests use synthetic Thai text; real-world noisy OCR or abbreviated addresses may degrade extraction accuracy.

---

## License

| Component | License |
| :--- | :--- |
| Orchestrator, Frontend & Adapters | Apache-2.0 |
| `DuckerPII-Thai-Base` Weights | Apache-2.0 |
| `ducker_time` / `ducker_address` Vendored Runtime | MIT / Apache-2.0 |
