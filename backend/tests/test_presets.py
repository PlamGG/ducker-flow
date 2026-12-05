import os

os.environ["DUCKER_USE_MOCK"] = "true"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app, limiter  # noqa: E402
from app.presets import PRESETS  # noqa: E402

VALID_RAG_STAGES = {"ingest", "protect", "structure", "chunk", "query"}


def test_presets_regression_mock() -> None:
    limiter.reset()
    client = TestClient(app)

    ready_presets = [p for p in PRESETS if p.status == "ready"]
    assert {p.preset_id for p in ready_presets} == {
        "order_extraction",
        "pdpa_masking",
        "rag_ready",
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
