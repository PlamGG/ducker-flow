# Vercel Deployment Notes & Troubleshooting (DuckerFlow)

สรุปปัญหาที่พบจริงระหว่าง Deploy Monorepo (`frontend/` Next.js + `backend/` FastAPI) ขึ้น Vercel Hobby และวิธีแก้ไข:

## 1. Vercel `services` ใน `vercel.json` ยังเป็น Beta (`private: true`)
* **อาการ:** ใส่ `"services"` ใน `vercel.json` แล้วเจอ error `rootDirectory` / `routePrefix` / `type` / `memory` ไม่อยู่ใน schema หรือ deploy ผ่าน (`● Ready`) แต่เปิด `/` ได้ `404 NOT_FOUND`
* **วิธีแก้:** แยก Deploy เป็น **2 โปรเจกต์บน Vercel** จาก Repo `PlamGG/ducker-flow` เดียวกัน:
  * **Frontend (`ducker-flow`):** Root Directory = `frontend`, Framework Preset = `Next.js`
  * **Backend (`ducker-flow-api`):** Root Directory = `backend`, Framework Preset = `FastAPI`
  * เชื่อมกันผ่าน Environment Variable `BACKEND_URL` ในโปรเจกต์ Frontend

## 2. `ModuleNotFoundError: No module named 'huggingface_hub'` ตอน Build Backend
* **อาการ:** Vercel Python Builder (`uv`) ติดตั้งแพ็กเกจจาก `backend/pyproject.toml` (`[project].dependencies`) ไม่ใช่ `requirements.txt` ทำให้ `prefetch_models.py` หา `huggingface_hub` ไม่เจอ
* **วิธีแก้:** ย้าย runtime dependencies (`onnxruntime`, `tokenizers`, `huggingface-hub`, `python-crfsuite`, `pythainlp`, `rapidfuzz`) จาก `[project.optional-dependencies].core` เข้ามาอยู่ใน `[project].dependencies` ของ `backend/pyproject.toml`

## 3. `No Output Directory named "public" found` ตอน Build Frontend
* **อาการ:** Build ของ `frontend/` พังเพราะ **Framework Preset** ใน Vercel Project Settings ยังค้างเป็น `Other`
* **วิธีแก้:** เปลี่ยน **Framework Preset** เป็น **`Next.js`** แล้ว Redeploy

## 4. Environment Variables ที่ต้องตั้ง
* **Backend (`ducker-flow-api`):** `ORT_INTRA_OP_THREADS=1` (สำหรับ Vercel Hobby 1 vCPU)
* **Frontend (`ducker-flow`):** `BACKEND_URL=https://ducker-flow-api.vercel.app`
