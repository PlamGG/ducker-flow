import sys
from pathlib import Path
from typing import Any

_VENDOR_DIR = str(Path(__file__).resolve().parent / "_vendor")
if _VENDOR_DIR not in sys.path:
    sys.path.insert(0, _VENDOR_DIR)

from duckerquery import QueryEngine  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeStatus, PipelineEnvelope, RagStage  # noqa: E402

_DEFAULT_DOMAIN_DOCS = [
    "ศาลาว่าการกรุงเทพมหานคร เปิดให้บริการวันจันทร์ถึงศุกร์",
    "คู่มือติดตั้งระบบ FastAPI และ Python บนเซิร์ฟเวอร์",
    "ติดต่อฝ่ายบริการลูกค้า สอบถามสถานะคำสั่งซื้อและพัสดุ",
    "นโยบายคุ้มครองข้อมูลส่วนบุคคล PDPA สำหรับระบบ RAG ภาษาไทย",
]


class DuckerQueryAdapter(BaseNodeAdapter):
    """Tier 1 CPU fast-path adapter (Trie + bidirectional Kasemanee normalization)."""

    node_id = "ducker_query"
    rag_stage: RagStage = "query"
    version = "tier1-kasemanee"
    model = "Tier 1: Kasemanee + Trie (no GGUF)"
    status: NodeStatus = "ready"

    def __init__(self) -> None:
        self._engine = QueryEngine().fit(_DEFAULT_DOMAIN_DOCS)

    async def run(
        self, envelope: PipelineEnvelope, config: dict[str, Any]
    ) -> PipelineEnvelope:
        text = envelope.current_text
        if not text.strip():
            return envelope

        res = self._engine.suggest(text, top_k=3)
        normalized = res.get("normalized_query")
        if isinstance(normalized, str) and normalized.strip():
            envelope.current_text = normalized
        return envelope
