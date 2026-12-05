import asyncio
from abc import ABC, abstractmethod
from typing import Any

from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage


class BaseNodeAdapter(ABC):
    """Contract for all DuckerFlow pipeline nodes.

    Every node must read input from `envelope.current_text` (never `raw_input_text`)
    and update `envelope.current_text` when modifying text so node ordering takes effect.
    """

    node_id: str
    rag_stage: RagStage
    version: str
    model: str
    status: NodeStatus = "ready"
    message: str | None = None
    catalog_meta: NodeCatalogMeta | None = None

    @abstractmethod
    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        """Process envelope and return updated envelope."""

    async def run_with_timeout(
        self,
        envelope: PipelineEnvelope,
        config: dict[str, Any],
        timeout_s: float = 5.0,
    ) -> PipelineEnvelope:
        """Execute node with per-node timeout guard."""
        return await asyncio.wait_for(self.run(envelope, config), timeout=timeout_s)
