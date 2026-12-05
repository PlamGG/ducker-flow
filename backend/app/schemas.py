from typing import TYPE_CHECKING, Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

if TYPE_CHECKING:
    pass

RagStage = Literal["ingest", "protect", "structure", "chunk", "query"]
NodeStatus = Literal["ready", "unavailable"]
TraceStatus = Literal["ok", "unavailable", "fallback", "error"]
SeatType = Literal["head", "middle", "terminal", "side"]

VALID_NODE_IDS = frozenset(
    {
        "ducker_address",
        "ducker_time",
        "ducker_pii",
        "ducker_chunk",
        "ducker_sku",
        "ducker_query",
        "ducker_ocr",
    }
)


def is_known_node_id(node_id: str) -> bool:
    if node_id in VALID_NODE_IDS:
        return True
    from app.registry import registry

    return registry.get(node_id) is not None


class StepConfig(BaseModel):
    node: str
    enabled: bool = True
    config: dict[str, Any] = Field(default_factory=dict)

    @field_validator("node")
    @classmethod
    def validate_node_in_registry(cls, v: str) -> str:
        if not is_known_node_id(v):
            raise ValueError("Unknown node")
        return v


class PipelineRunRequest(BaseModel):
    input_text: str = Field(..., max_length=3000)
    steps: list[StepConfig] = Field(..., min_length=1, max_length=10)

    model_config = {
        "json_schema_extra": {
            "example": {
                "input_text": (
                    "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
                    "เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง"
                ),
                "steps": [
                    {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
                    {"node": "ducker_address", "enabled": True, "config": {}},
                    {"node": "ducker_time", "enabled": True, "config": {}},
                ],
            }
        }
    }


class SingleNodeRunRequest(BaseModel):
    input_text: str = Field(..., max_length=3000)
    config: dict[str, Any] = Field(default_factory=dict)

    model_config = {
        "json_schema_extra": {
            "example": {
                "input_text": "ติดต่อ คุณสมมติ ใจดี โทร 080-000-0001",
                "config": {},
            }
        }
    }


class ExtractedData(BaseModel):
    pii: list[dict[str, Any]] = Field(default_factory=list)
    sku: dict[str, Any] = Field(default_factory=dict)
    address: dict[str, Any] = Field(default_factory=dict)
    datetime: list[dict[str, Any]] = Field(default_factory=list)


class TraceItem(BaseModel):
    step: int
    node: str
    status: TraceStatus
    latency_ms: float
    fallback_used: bool = False
    text_changed: bool = False
    error: Optional[str] = None


class PipelineEnvelope(BaseModel):
    """Internal envelope passed between adapters. Nodes must read from current_text."""

    raw_input_text: str
    current_text: str
    chunks: list[dict[str, Any]] = Field(default_factory=list)
    extracted: ExtractedData = Field(default_factory=ExtractedData)


class PipelineRunResponse(BaseModel):
    request_id: str
    total_latency_ms: float
    raw_input_text: str
    current_text: str
    final_text: str
    chunks: list[dict[str, Any]] = Field(default_factory=list)
    extracted: ExtractedData = Field(default_factory=ExtractedData)
    trace: list[TraceItem] = Field(default_factory=list)


class NodeCatalogMeta(BaseModel):
    model_config = {"protected_namespaces": ()}

    th_name: str
    brand: str
    project_name: str
    what_it_does: str
    example_before: str
    example_after: str
    metric: str
    latency_ms: float = 0.0
    model_slug: str = "rule-based"
    seat_type: SeatType = "middle"
    default_slot: int = 0
    links: dict[str, str] = Field(default_factory=dict)


class NodeInfo(BaseModel):
    node_id: str
    rag_stage: RagStage
    version: str
    model: str
    status: NodeStatus
    message: Optional[str] = None
    catalog: Optional[NodeCatalogMeta] = None


class PresetSample(BaseModel):
    kind: Literal["happy", "edge", "order-sensitive"]
    label: str
    input_text: str
    note: Optional[str] = None


class PresetInfo(BaseModel):
    preset_id: str
    title: str
    description: str
    rag_stage: list[RagStage]
    status: NodeStatus
    steps: list[StepConfig]
    samples: list[PresetSample]
