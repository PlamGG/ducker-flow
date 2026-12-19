import os
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import app, limiter
from app.presets import PRESETS
from app.registry import registry

VALID_RAG_STAGES = {"ingest", "protect", "structure", "chunk", "query"}


@pytest.fixture(scope="module", autouse=True)
def use_mock_registry() -> Iterator[None]:
    """Ensure mock adapters are loaded cleanly for preset regression tests."""
    prev = os.environ.get("DUCKER_USE_MOCK")
    os.environ["DUCKER_USE_MOCK"] = "true"
    registry.reload()
    yield
    if prev is None:
        os.environ.pop("DUCKER_USE_MOCK", None)
    else:
        os.environ["DUCKER_USE_MOCK"] = prev
    registry.reload()


def test_presets_regression_mock() -> None:
    limiter.reset()
    client = TestClient(app)

    ready_presets = [p for p in PRESETS if p.status == "ready"]
    assert {p.preset_id for p in ready_presets} == {
        "order_extraction",
        "pdpa_masking",
        "rag_ready",
        'full_rag_prep',
    }

    for preset in ready_presets:
        assert preset.rag_stage
        assert all(stage in VALID_RAG_STAGES for stage in preset.rag_stage)
        assert len(preset.samples) == 3
        assert {s.kind for s in preset.samples} == {"happy", "edge", "order-sensitive"}

        for sample in preset.samples:
            res = client.post(
                "/v1/pipeline/run",
                json={
                    "input_text": sample.input_text,
                    "steps": [s.model_dump() for s in preset.steps],
                },
            )
            assert res.status_code == 200
            data = res.json()
            assert len(data["trace"]) == len(preset.steps)
            assert all(t["status"] == "ok" for t in data["trace"])
