import asyncio
import os
from collections.abc import Iterator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.adapters.base import BaseNodeAdapter
from app.main import app, limiter
from app.registry import registry
from app.schemas import PipelineEnvelope

VALID_RAG_STAGES = {"ingest", "protect", "structure", "chunk", "query"}


@pytest.fixture(scope="module", autouse=True)
def use_mock_registry() -> Iterator[None]:
    """Ensure mock adapters are loaded cleanly for integration tests."""
    prev = os.environ.get("DUCKER_USE_MOCK")
    os.environ["DUCKER_USE_MOCK"] = "true"
    registry.reload()
    yield
    if prev is None:
        os.environ.pop("DUCKER_USE_MOCK", None)
    else:
        os.environ["DUCKER_USE_MOCK"] = prev
    registry.reload()


@pytest.fixture(autouse=True)
def reset_rate_limiter() -> None:
    """Reset in-memory rate limiter storage between tests."""
    limiter.reset()


def test_health_nodes_and_presets() -> None:
    client = TestClient(app)

    health_res = client.get("/v1/health")
    assert health_res.status_code == 200
    assert health_res.json() == {"status": "ok"}

    nodes_res = client.get("/v1/nodes")
    assert nodes_res.status_code == 200
    nodes = nodes_res.json()
    assert len(nodes) == 7
    for node in nodes:
        assert node["rag_stage"] in VALID_RAG_STAGES
        assert node["version"]
        assert node["model"]

    status_by_id = {n["node_id"]: n["status"] for n in nodes}
    assert status_by_id["ducker_address"] == "ready"
    assert status_by_id["ducker_time"] == "ready"
    assert status_by_id["ducker_pii"] == "ready"
    assert status_by_id["ducker_chunk"] == "ready"
    assert status_by_id['ducker_ocr'] == "ready"
    for pending_id in ('ducker_sku', 'ducker_query'):
        assert status_by_id[pending_id] == "unavailable"
        pending_node = next(n for n in nodes if n["node_id"] == pending_id)
        assert pending_node["model"] == "Coming soon"
        assert pending_node["version"] == "pending"
        assert pending_node["catalog"] is None

    presets_res = client.get("/v1/presets")
    assert presets_res.status_code == 200
    presets = presets_res.json()
    assert len(presets) == 6
    for preset in presets:
        assert preset["rag_stage"]
        assert all(stage in VALID_RAG_STAGES for stage in preset["rag_stage"])
        if preset["status"] == "unavailable":
            assert preset["description"] == "Coming soon"
            assert preset["samples"] == []
            assert preset["steps"] == []

    unknown_single = client.post(
        "/v1/nodes/non_existent_node/run",
        json={"input_text": "สวัสดี", "config": {}},
    )
    assert unknown_single.status_code == 404
    assert "ducker_sku" not in unknown_single.text


def test_order_sensitivity_contract() -> None:
    client = TestClient(app)
    sample_text = (
        "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
        "เขตคลองเตย กทม 10110 โทร 080-000-0001"
    )

    # Order 1: address -> pii (address extracted before masking)
    res_addr_first = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": sample_text,
            "steps": [
                {"node": "ducker_address", "enabled": True, "config": {}},
                {"node": "ducker_pii", "enabled": True, "config": {}},
            ],
        },
    )
    assert res_addr_first.status_code == 200
    data1 = res_addr_first.json()
    assert data1["extracted"]["address"] != {}
    assert data1["extracted"]["address"]["postcode"] == "10110"
    assert "[ADDRESS]" in data1["final_text"]
    assert "[PHONE]" in data1["final_text"]

    # Order 2: pii -> address (address masked before extraction -> contract: address is empty)
    res_pii_first = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": sample_text,
            "steps": [
                {"node": "ducker_pii", "enabled": True, "config": {}},
                {"node": "ducker_address", "enabled": True, "config": {}},
            ],
        },
    )
    assert res_pii_first.status_code == 200
    data2 = res_pii_first.json()
    assert data2["extracted"]["address"] == {}
    assert len(data2["trace"]) == 2


def test_error_boundaries_and_graceful_degradation(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)

    # 1. Empty input_text
    res_empty = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "",
            "steps": [{"node": "ducker_pii", "enabled": True, "config": {}}],
        },
    )
    assert res_empty.status_code == 200
    assert len(res_empty.json()["trace"]) == 1

    # 2. Input too long (> 3000 chars)
    res_long = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "ก" * 3001,
            "steps": [{"node": "ducker_pii", "enabled": True, "config": {}}],
        },
    )
    assert res_long.status_code in (413, 422)

    # 3. Unknown node not in Registry
    res_unknown = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "สวัสดี",
            "steps": [{"node": "non_existent_node", "enabled": True, "config": {}}],
        },
    )
    assert res_unknown.status_code == 422

    # 4. Graceful degradation with unavailable node in middle of pipeline
    res_degraded = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "ติดต่อ คุณสมมติ โทร 080-000-0001",
            "steps": [
                {"node": "ducker_sku", "enabled": True, "config": {}},
                {"node": "ducker_pii", "enabled": True, "config": {}},
            ],
        },
    )
    assert res_degraded.status_code == 200
    trace = res_degraded.json()["trace"]
    assert len(trace) == 2
    assert trace[0]["status"] == "unavailable"
    assert trace[0]["error"] == "Coming soon"
    assert trace[1]["status"] == "ok"
    assert "[PHONE]" in res_degraded.json()["final_text"]

    # 5. Timeout / error on a node still returns full trace
    class SlowAdapter(BaseNodeAdapter):
        node_id = "ducker_address"
        rag_stage = "structure"
        version = "test"
        model = "none"

        async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
            await asyncio.sleep(0.2)
            return envelope

    monkeypatch.setattr(
        registry,
        "_adapters",
        {**registry._adapters, "ducker_address": SlowAdapter()},
    )
    monkeypatch.setattr("app.main.NODE_TIMEOUT_S", 0.01)

    res_timeout = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "ทดสอบ timeout",
            "steps": [
                {"node": "ducker_address", "enabled": True, "config": {}},
                {"node": "ducker_pii", "enabled": True, "config": {}},
            ],
        },
    )
    assert res_timeout.status_code == 200
    timeout_trace = res_timeout.json()["trace"]
    assert len(timeout_trace) == 2
    assert timeout_trace[0]["status"] == "error"
    assert "timed out" in (timeout_trace[0]["error"] or "").lower()
    assert timeout_trace[1]["status"] == "ok"


def test_rate_limit_429() -> None:
    client = TestClient(app)
    payload = {
        "input_text": "สวัสดี",
        "steps": [{"node": "ducker_pii", "enabled": True, "config": {}}],
    }
    statuses = [client.post("/v1/pipeline/run", json=payload).status_code for _ in range(25)]
    assert 429 in statuses


@pytest.mark.asyncio
async def test_concurrent_requests() -> None:
    transport = httpx.ASGITransport(app=app)
    payload = {
        "input_text": "ติดต่อ คุณสมมติ โทร 080-000-0001",
        "steps": [
            {"node": "ducker_address", "enabled": True, "config": {}},
            {"node": "ducker_pii", "enabled": True, "config": {}},
        ],
    }
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
        responses = await asyncio.gather(
            *[ac.post("/v1/pipeline/run", json=payload) for _ in range(10)]
        )
    assert all(r.status_code == 200 for r in responses)
