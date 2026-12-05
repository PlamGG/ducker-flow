import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

_VENDOR_DIR = str(Path(__file__).resolve().parent / "_vendor")
if _VENDOR_DIR not in sys.path:
    sys.path.insert(0, _VENDOR_DIR)

from thai_temporal_normalizer import parse_thai_temporal  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage  # noqa: E402

BANGKOK_TZ = timezone(timedelta(hours=7))


class DuckerTimeAdapter(BaseNodeAdapter):
    """Always-On rule-based adapter for Thai temporal normalization (ISO-8601)."""

    node_id = "ducker_time"
    rag_stage: RagStage = "structure"
    version = "2d3fb43"
    model = "none"
    status: NodeStatus = "ready"
    catalog_meta = NodeCatalogMeta(
        th_name="แยกวันเวลา",
        brand="DuckerTime",
        project_name="Thai-Temporal-Normalizer",
        what_it_does=(
            "แปลงวัน-เวลาภาษาไทยธรรมชาติ (นาฬิกา 6 ช่วง, พ.ศ. ย่อ, คำสัมพัทธ์, คืนข้ามวัน) "
            "เป็น ISO-8601 แบบ Rule-based"
        ),
        example_before="คืนวันศุกร์ ตีสอง",
        example_after="Saturday 02:00:00+07:00",
        metric="p95 0.20ms · RAM 22.8MB",
        latency_ms=4.0,
        model_slug="rule-based",
        seat_type="middle",
        default_slot=1,
        links={
            "github": "https://github.com/PlamGG/Thai-Temporal-Normalizer",
            "huggingface": "https://huggingface.co/DuckerMaster/DuckerTime-Normalize-Thai",
            "dataset": (
                "https://huggingface.co/datasets/DuckerMaster/"
                "Thai-Natural-DateTime-Dataset"
            ),
        },
    )

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        text = envelope.current_text
        if not text.strip():
            return envelope

        ref_raw = config.get("reference_time")
        if isinstance(ref_raw, str) and ref_raw.strip():
            ref_dt = datetime.fromisoformat(ref_raw)
        else:
            ref_dt = datetime.now(BANGKOK_TZ)

        entities = parse_thai_temporal(text, reference_time=ref_dt, timezone="Asia/Bangkok")
        for ent in entities:
            if hasattr(ent, "model_dump"):
                envelope.extracted.datetime.append(ent.model_dump())
            else:
                envelope.extracted.datetime.append(vars(ent))

        return envelope
