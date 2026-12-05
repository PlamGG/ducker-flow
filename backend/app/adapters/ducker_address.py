import asyncio
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

import pycrfsuite
from huggingface_hub import hf_hub_download

os.environ.setdefault("PYTHAINLP_DATA_DIR", os.path.join(tempfile.gettempdir(), "pythainlp-data"))

_VENDOR_ROOT = Path(__file__).resolve().parent / "_vendor" / "thai_address_parser"
if str(_VENDOR_ROOT) not in sys.path:
    sys.path.insert(0, str(_VENDOR_ROOT))

from src.stages.stage1_regex import Stage1RegexEngine  # noqa: E402
from src.stages.stage2_geothai import Stage2GeoThaiEngine  # noqa: E402
from src.stages.stage3_features import FeatureExtractor  # noqa: E402

from app.adapters.base import BaseNodeAdapter  # noqa: E402
from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage  # noqa: E402

HF_REPO_ID = "DuckerMaster/DuckerAddress-Parse-Thai-Base"
DEFAULT_VERSION = "305d0d3"


class DuckerAddressAdapter(BaseNodeAdapter):
    """Always-On CRF + GeoThai adapter for Thai address component parsing."""

    node_id = "ducker_address"
    rag_stage: RagStage = "structure"
    version = DEFAULT_VERSION
    model = f"{HF_REPO_ID} (CRF)"
    status: NodeStatus = "ready"
    catalog_meta = NodeCatalogMeta(
        th_name="แยกที่อยู่",
        brand="DuckerAddress",
        project_name="Thai-Address-Component-Parser",
        what_it_does=(
            "แยกองค์ประกอบที่อยู่ไทย 5 ขั้น (Regex + GeoThai Trie + CRF) "
            "เป็นบ้านเลขที่ ซอย ถนน ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์"
        ),
        example_before="124/5 ต.ประชาธิปัตย์ อ.ธัญบุรี ปทุมธานี 12130",
        example_after="{subdistrict, district, 12130}",
        metric="Macro-F1 0.9626 · p95 3.88ms",
        latency_ms=6.3,
        model_slug="geothai-crf",
        seat_type="middle",
        default_slot=0,
        links={
            "github": "https://github.com/PlamGG/Thai-Address-Component-Parser",
            "huggingface": "https://huggingface.co/DuckerMaster/DuckerAddress-Parse-Thai-Base",
            "dataset": (
                "https://huggingface.co/datasets/DuckerMaster/"
                "Thai-Unstructured-Address-Parsing"
            ),
        },
    )

    def __init__(self) -> None:
        hf_rev = os.getenv("DUCKER_ADDRESS_HF_REV", "").strip()
        if hf_rev:
            model_path = hf_hub_download(
                repo_id=HF_REPO_ID,
                filename="address_crf.crfsuite",
                revision=hf_rev,
            )
            self.version = hf_rev
        else:
            model_path = str(_VENDOR_ROOT / "assets" / "address_crf.crfsuite")

        self._stage1 = Stage1RegexEngine()
        self._stage2 = Stage2GeoThaiEngine()
        self._extractor = FeatureExtractor(stage1=self._stage1, stage2=self._stage2)

        self._tagger = pycrfsuite.Tagger()
        if not os.path.isfile(model_path):
            raise FileNotFoundError(f"CRF model not found at {model_path}")
        self._tagger.open(model_path)

    def _predict_sync(self, text: str) -> dict[str, Any]:
        if not text.strip():
            return {}

        features, _, token_offsets = self._extractor.extract_features_and_labels(text)
        if not features:
            return {}

        predicted_tags = self._tagger.tag(features)
        components: dict[str, str] = {}
        curr_entity: str | None = None
        curr_start: int | None = None
        curr_end: int | None = None

        for i, tag in enumerate(predicted_tags):
            _, r_start, r_end = token_offsets[i]
            if tag.startswith("B-"):
                if curr_entity and curr_start is not None and curr_end is not None:
                    components.setdefault(curr_entity, text[curr_start:curr_end].strip())
                curr_entity = tag[2:]
                curr_start = r_start
                curr_end = r_end
            elif tag.startswith("I-") and curr_entity == tag[2:]:
                curr_end = r_end
            else:
                if curr_entity and curr_start is not None and curr_end is not None:
                    components.setdefault(curr_entity, text[curr_start:curr_end].strip())
                curr_entity = None
                curr_start = None
                curr_end = None

        if curr_entity and curr_start is not None and curr_end is not None:
            components.setdefault(curr_entity, text[curr_start:curr_end].strip())

        return components

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        loop = asyncio.get_running_loop()
        components = await loop.run_in_executor(
            None, self._predict_sync, envelope.current_text
        )
        if components:
            envelope.extracted.address = components
        return envelope
