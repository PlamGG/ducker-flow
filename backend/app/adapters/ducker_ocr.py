import sys
from pathlib import Path
from typing import Any

_VENDOR_DIR = str(Path(__file__).resolve().parent / "_vendor")
if _VENDOR_DIR not in sys.path:
    sys.path.insert(0, _VENDOR_DIR)

from duckerocr_tier1 import Stage1Normalizer  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeStatus, PipelineEnvelope, RagStage  # noqa: E402


class DuckerOCRAdapter(BaseNodeAdapter):
    """Tier 1 deterministic Thai OCR normalizer (<0.1ms, zero numeric alteration)."""

    node_id = "ducker_ocr"
    rag_stage: RagStage = "ingest"
    version = "tier1-rule"
    model = "Tier 1: Rule-based Normalizer (no ByT5)"
    status: NodeStatus = "ready"

    def __init__(self) -> None:
        self._normalizer = Stage1Normalizer()

    async def run(
        self, envelope: PipelineEnvelope, config: dict[str, Any]
    ) -> PipelineEnvelope:
        text = envelope.current_text
        if not text.strip():
            return envelope

        res = self._normalizer.process(text)
        envelope.current_text = res.normalized_text
        return envelope
