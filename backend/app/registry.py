import logging
import os
import re
from typing import Any

from app.adapters.base import BaseNodeAdapter
from app.schemas import NodeInfo, NodeStatus, PipelineEnvelope, RagStage

logger = logging.getLogger("duckerflow")


class MockPIIAdapter(BaseNodeAdapter):
    """Step 1 mock adapter for ducker_pii: masks synthetic phone/address/name."""

    node_id = "ducker_pii"
    rag_stage: RagStage = "protect"
    version = "mock-0.1.0"
    model = "DuckerMaster/DuckerPII-Thai-Base@mock"
    status: NodeStatus = "ready"

    _PHONE_RE = re.compile(r"0\d{1,2}-\d{3}-\d{4}")
    _NAME_RE = re.compile(r"(?:นาย|นาง|นางสาว|คุณ)[ก-๙]+(?:\s+[ก-๙]+)?")
    _ADDR_RE = re.compile(
        r"\d+/\d+\s*ซ\.[ก-๙0-9\s]+แขวง[ก-๙]+\s*เขต[ก-๙]+\s*กทม\.?\s*\d{5}"
    )

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        text = envelope.current_text
        pii_found: list[dict[str, Any]] = []

        for pattern, tag in (
            (self._ADDR_RE, "[ADDRESS]"),
            (self._PHONE_RE, "[PHONE]"),
            (self._NAME_RE, "[NAME]"),
        ):
            for match in pattern.finditer(text):
                pii_found.append({"type": tag.strip("[]"), "span": match.group(0)})
            text = pattern.sub(tag, text)

        envelope.current_text = text
        envelope.extracted.pii.extend(pii_found)
        return envelope


class MockAddressAdapter(BaseNodeAdapter):
    """Step 1 mock adapter for ducker_address: extracts synthetic Thai address."""

    node_id = "ducker_address"
    rag_stage: RagStage = "structure"
    version = "mock-0.1.0"
    model = "bundle:thai-address.crfsuite@mock"
    status: NodeStatus = "ready"

    _ADDR_PATTERN = re.compile(
        r"(?P<house_no>\d+/\d+)\s*ซ\.(?P<soi>[ก-๙0-9\s]+?)\s+"
        r"แขวง(?P<subdistrict>[ก-๙]+)\s+เขต(?P<district>[ก-๙]+)\s+"
        r"(?P<province>กทม\.?|กรุงเทพมหานคร)\s+(?P<postcode>\d{5})"
    )

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        match = self._ADDR_PATTERN.search(envelope.current_text)
        if match:
            envelope.extracted.address = {
                "house_no": match.group("house_no").strip(),
                "soi": match.group("soi").strip(),
                "subdistrict": match.group("subdistrict").strip(),
                "district": match.group("district").strip(),
                "province": match.group("province").strip(),
                "postcode": match.group("postcode").strip(),
            }
        return envelope


class MockTimeAdapter(BaseNodeAdapter):
    """Step 2 mock adapter for ducker_time."""

    node_id = "ducker_time"
    rag_stage: RagStage = "structure"
    version = "mock-0.1.0"
    model = "none"
    status: NodeStatus = "ready"

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        if "พรุ่งนี้" in envelope.current_text or "ศุกร์หน้า" in envelope.current_text:
            envelope.extracted.datetime.append({"iso": "2026-12-04T21:00:00+07:00"})
        return envelope


class UnavailableAdapter(BaseNodeAdapter):
    """Placeholder adapter for nodes not yet enabled in Step 1."""

    def __init__(
        self,
        node_id: str,
        rag_stage: RagStage,
        version: str,
        model: str,
        message: str = "Coming soon",
    ) -> None:
        self.node_id = node_id
        self.rag_stage = rag_stage
        self.version = version
        self.model = model
        self.status = "unavailable"
        self.message = message

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        return envelope


class NodeRegistry:
    """Central registry holding all 7 standard DuckerFlow nodes."""

    def __init__(self) -> None:
        self._adapters: dict[str, BaseNodeAdapter] = {}
        self._register_defaults()

    def reload(self) -> None:
        """Reload registered adapters according to current environment settings."""
        self._adapters.clear()
        self._register_defaults()

    def _register_defaults(self) -> None:
        use_mock = os.getenv("DUCKER_USE_MOCK", "false").lower() in ("1", "true", "yes")

        if use_mock:
            address_adapter: BaseNodeAdapter = MockAddressAdapter()
            pii_adapter: BaseNodeAdapter = MockPIIAdapter()
            time_adapter: BaseNodeAdapter = MockTimeAdapter()
            from app.adapters.ducker_chunk import DuckerChunkAdapter

            chunk_adapter: BaseNodeAdapter = DuckerChunkAdapter()
            from app.adapters.ducker_ocr import DuckerOCRAdapter

            ocr_adapter: BaseNodeAdapter = DuckerOCRAdapter()
        else:
            try:
                from app.adapters.ducker_address import DuckerAddressAdapter

                address_adapter = DuckerAddressAdapter()
            except Exception as exc:
                address_adapter = UnavailableAdapter(
                    node_id="ducker_address",
                    rag_stage="structure",
                    version="305d0d3",
                    model="DuckerMaster/DuckerAddress-Parse-Thai-Base (CRF)",
                    message=f"Unavailable: {type(exc).__name__}",
                )

            try:
                from app.adapters.ducker_pii import DuckerPIIAdapter

                pii_adapter = DuckerPIIAdapter()
            except Exception as exc:
                logger.exception("Failed to initialize ducker_pii adapter")
                pii_adapter = UnavailableAdapter(
                    node_id="ducker_pii",
                    rag_stage="protect",
                    version="fccf4757e95b7b08fa874c29d30f7ce482a2a8ba",
                    model="DuckerMaster/DuckerPII-Thai-Base (onnx/model_int8.onnx)",
                    message=f"Unavailable: {type(exc).__name__}",
                )

            try:
                from app.adapters.ducker_time import DuckerTimeAdapter

                time_adapter = DuckerTimeAdapter()
            except Exception as exc:
                time_adapter = UnavailableAdapter(
                    node_id="ducker_time",
                    rag_stage="structure",
                    version="2d3fb43",
                    model="none",
                    message=f"Unavailable: {type(exc).__name__}",
                )

            try:
                from app.adapters.ducker_chunk import DuckerChunkAdapter

                chunk_adapter = DuckerChunkAdapter()
            except Exception as exc:
                chunk_adapter = UnavailableAdapter(
                    node_id="ducker_chunk",
                    rag_stage="chunk",
                    version="4df6b1c",
                    model="none",
                    message=f"Unavailable: {type(exc).__name__}",
                )

            try:
                from app.adapters.ducker_ocr import DuckerOCRAdapter

                ocr_adapter = DuckerOCRAdapter()
            except Exception as exc:
                ocr_adapter = UnavailableAdapter(
                    node_id="ducker_ocr",
                    rag_stage="ingest",
                    version="tier1-rule",
                    model="Tier 1: Rule-based Normalizer (no ByT5)",
                    message=f"Unavailable: {type(exc).__name__}",
                )

        # Prepared adapters in app/adapters/ (ducker_sku, ducker_query)
        # remain gated as Coming soon until their full release on the Hub.
        adapters: list[BaseNodeAdapter] = [
            address_adapter,
            time_adapter,
            pii_adapter,
            chunk_adapter,
            ocr_adapter,
            UnavailableAdapter(
                node_id="ducker_sku",
                rag_stage="structure",
                version="pending",
                model="Coming soon",
            ),
            UnavailableAdapter(
                node_id="ducker_query",
                rag_stage="query",
                version="pending",
                model="Coming soon",
            ),
        ]
        for adapter in adapters:
            self._adapters[adapter.node_id] = adapter

    def get(self, node_id: str) -> BaseNodeAdapter | None:
        return self._adapters.get(node_id)

    def list_nodes(self) -> list[NodeInfo]:
        return [
            NodeInfo(
                node_id=a.node_id,
                rag_stage=a.rag_stage,
                version=a.version,
                model=a.model,
                status=a.status,
                message=a.message,
                catalog=a.catalog_meta if a.status == "ready" else None,
            )
            for a in self._adapters.values()
        ]


registry = NodeRegistry()
