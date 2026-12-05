import os
import sys
from pathlib import Path
from typing import Any

_VENDOR_DIR = str(Path(__file__).resolve().parent / "_vendor")
if _VENDOR_DIR not in sys.path:
    sys.path.insert(0, _VENDOR_DIR)

from duckersku.baseline import RegexBaselineParser  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage  # noqa: E402


class DuckerSKUAdapter(BaseNodeAdapter):
    """Hybrid Thai E-Commerce SKU parser (Tier 1 Regex/Unit + optional Tier 2 ONNX)."""

    node_id = "ducker_sku"
    rag_stage: RagStage = "structure"
    version = "tier1-regex"
    model = "DuckerMaster/DuckerSKU-Parse-Thai-Base"
    status: NodeStatus = "ready"
    catalog_meta = NodeCatalogMeta(
        th_name="แยกรหัสสินค้า",
        brand="DuckerSKU",
        project_name="Thai-Ecommerce-SKU-Parser",
        what_it_does=(
            "สกัดคุณลักษณะสินค้าไทย 7 ประเภท (Brand, Color, Size, Material, Gender, "
            "Quantity, Unit) และแปลงหน่วยแพ็คเป็นมาตรฐาน"
        ),
        example_before="เสื้อยืดสีดำ ไซส์ XL แพ็ค 3 ตัว",
        example_after="color: ดำ, size: XL, 3 pcs",
        metric="Span F1 0.8060 · Unit 98.8%",
        latency_ms=2.0,
        model_slug="regex-unit",
        seat_type="middle",
        default_slot=2,
        links={
            "huggingface": "https://huggingface.co/DuckerMaster/DuckerSKU-Parse-Thai-Base",
            "dataset": "https://huggingface.co/datasets/DuckerMaster/Thai-Ecommerce-SKU-Synthetic",
        },
    )

    def __init__(self) -> None:
        self._regex_parser = RegexBaselineParser()
        self._hybrid_parser = None

        model_dir = os.getenv("DUCKER_SKU_MODEL_DIR", "").strip()
        if model_dir and Path(model_dir).exists():
            try:
                from duckersku.parser import SKUParser

                self._hybrid_parser = SKUParser(
                    model_dir=model_dir,
                    intra_op_num_threads=1,
                    hybrid=True,
                )
                self.version = "hybrid-int8"
            except Exception:
                self._hybrid_parser = None

    async def run(
        self, envelope: PipelineEnvelope, config: dict[str, Any]
    ) -> PipelineEnvelope:
        text = envelope.current_text
        if not text.strip():
            return envelope

        if self._hybrid_parser is not None:
            res = self._hybrid_parser.parse(text)
            envelope.extracted.sku = {
                "attributes": res.get("attributes", {}),
                "normalized_units": res.get("normalized_units", []),
                "mode": "hybrid",
            }
            return envelope

        res = self._regex_parser.parse(text)
        attrs = {
            k: v for k, v in res.get("attributes", {}).items() if v
        }

        envelope.extracted.sku = {
            "attributes": attrs,
            "normalized_units": res.get("normalized_units", []),
            "mode": "tier1_regex",
        }
        return envelope
