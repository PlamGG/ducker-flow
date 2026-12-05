import sys
import warnings
from pathlib import Path
from typing import Any

_VENDOR_DIR = str(Path(__file__).resolve().parent / "_vendor")
if _VENDOR_DIR not in sys.path:
    sys.path.insert(0, _VENDOR_DIR)

with warnings.catch_warnings():
    warnings.simplefilter("ignore", UserWarning)
    from duckerchunk import ClauseChunker  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage  # noqa: E402


class DuckerChunkAdapter(BaseNodeAdapter):
    """CPU-only rule-based adapter for Thai RAG clause chunking."""

    node_id = "ducker_chunk"
    rag_stage: RagStage = "chunk"
    version = "4df6b1c"
    model = "none"
    status: NodeStatus = "ready"
    catalog_meta = NodeCatalogMeta(
        th_name="หั่นเอกสาร",
        brand="DuckerChunk",
        project_name="Thai-RAG-Clause-Chunker",
        what_it_does=(
            "หั่นเอกสารไทยสำหรับ RAG (CPU-only, ไม่ใช้โมเดล/GPU): ซ่อม PDF noise, "
            "คงหัวตาราง Markdown และอ้างอิง page_range + start_char:end_char"
        ),
        example_before="หน้า 1/5 # สัญญาเช่า หากผู้เช่า...",
        example_after="contextual_text + page_range",
        metric="CPU-only · 0 LLM/GPU",
        latency_ms=2.5,
        model_slug="rule-based",
        seat_type="terminal",
        default_slot=0,
        links={"github": "https://github.com/PlamGG/Thai-RAG-Clause-Chunker"},
    )

    def __init__(self) -> None:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            self._default_chunker = ClauseChunker(
                chunk_size=384,
                chunk_overlap=1,
                inject_headers=True,
                tokenizer="default",
                profile="rule",
            )

    async def run(
        self, envelope: PipelineEnvelope, config: dict[str, Any]
    ) -> PipelineEnvelope:
        text = envelope.current_text
        if not text.strip():
            return envelope

        raw_size = config.get("chunk_size")
        if isinstance(raw_size, int) and raw_size >= 128:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", UserWarning)
                chunker = ClauseChunker(
                    chunk_size=raw_size,
                    chunk_overlap=1,
                    inject_headers=True,
                    tokenizer="default",
                    profile="rule",
                )
        else:
            chunker = self._default_chunker

        chunks = chunker.chunk(text)
        envelope.chunks = [
            {
                "chunk_id": c.chunk_id,
                "text": c.text,
                "contextual_text": c.contextual_text,
                "block_type": c.block_type,
                "heading_path": c.heading_path,
                "page_range": c.page_range,
                "start_char": c.start_char,
                "end_char": c.end_char,
                "token_count": c.token_count,
                "boundary_type": c.boundary_type,
            }
            for c in chunks
        ]
        return envelope
