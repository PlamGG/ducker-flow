import asyncio
import os
import time
from collections.abc import Iterator

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app, limiter
from app.presets import PRESETS
from app.registry import registry


@pytest.fixture(scope="module", autouse=True)
def use_real_registry() -> Iterator[None]:
    """Force real ONNX/CRF adapters for smoke release tests even after mock tests."""
    prev = os.environ.get("DUCKER_USE_MOCK")
    os.environ["DUCKER_USE_MOCK"] = "false"
    registry.reload()
    yield
    if prev is None:
        os.environ.pop("DUCKER_USE_MOCK", None)
    else:
        os.environ["DUCKER_USE_MOCK"] = prev
    registry.reload()


@pytest.fixture(autouse=True)
def reset_limiter() -> None:
    limiter.reset()


def test_real_ducker_pii_smoke_and_warm_latency() -> None:
    client = TestClient(app)

    nodes = client.get("/v1/nodes").json()
    for ready_id in ("ducker_address", "ducker_time", "ducker_pii", "ducker_chunk"):
        ready_node = next(n for n in nodes if n["node_id"] == ready_id)
        assert ready_node["status"] == "ready"
        assert ready_node["catalog"] is not None
        assert ready_node["catalog"]["th_name"]
        assert ready_node["catalog"]["brand"]
    pii_node = next(n for n in nodes if n["node_id"] == "ducker_pii")
    assert pii_node["status"] == "ready", f"ducker_pii failed to load: {pii_node.get('message')}"
    assert pii_node["rag_stage"] == "protect"
    assert pii_node["version"] == "fccf4757e95b7b08fa874c29d30f7ce482a2a8ba"
    assert pii_node["model"] == "DuckerMaster/DuckerPII-Thai-Base (onnx/model_int8.onnx)"

    payload = {
        "input_text": "ติดต่อ นายสมชาย ใจดี เบอร์โทร 081-234-5678 เพื่อยืนยันคำสั่งซื้อ",
        "steps": [{"node": "ducker_pii", "enabled": True, "config": {}}],
    }

    # Warmup call
    res_warmup = client.post("/v1/pipeline/run", json=payload)
    assert res_warmup.status_code == 200

    # Measured warm call
    t0 = time.perf_counter()
    res = client.post("/v1/pipeline/run", json=payload)
    warm_ms = (time.perf_counter() - t0) * 1000.0

    assert res.status_code == 200
    data = res.json()
    assert data["trace"][0]["status"] == "ok"
    assert data["final_text"] != payload["input_text"]
    assert len(data["extracted"]["pii"]) >= 1
    assert warm_ms < 2000.0, f"Warm latency too high: {warm_ms:.2f} ms"
    print(f"\n[SMOKE] ducker_pii warm latency: {warm_ms:.2f} ms | masked: {data['final_text']}")


def test_real_ducker_time_smoke_and_warm_latency() -> None:
    client = TestClient(app)

    nodes = client.get("/v1/nodes").json()
    time_node = next(n for n in nodes if n["node_id"] == "ducker_time")
    assert time_node["status"] == "ready", f"ducker_time failed to load: {time_node.get('message')}"
    assert time_node["rag_stage"] == "structure"
    assert time_node["model"] == "none"
    assert time_node["version"] == "2d3fb43"

    payload_rel = {
        "input_text": "นัดรับ ศุกร์หน้า 3 ทุ่ม",
        "steps": [
            {
                "node": "ducker_time",
                "enabled": True,
                "config": {"reference_time": "2026-12-02T10:00:00+07:00"},
            }
        ],
    }

    # Warmup call
    assert client.post("/v1/pipeline/run", json=payload_rel).status_code == 200

    # Measured warm call
    t0 = time.perf_counter()
    res_rel = client.post("/v1/pipeline/run", json=payload_rel)
    warm_ms = (time.perf_counter() - t0) * 1000.0

    assert res_rel.status_code == 200
    data_rel = res_rel.json()
    assert data_rel["trace"][0]["status"] == "ok"
    assert data_rel["final_text"] == payload_rel["input_text"]
    assert len(data_rel["extracted"]["datetime"]) >= 1
    assert any("2026-12-" in str(item) for item in data_rel["extracted"]["datetime"])
    print(
        f"\n[SMOKE] ducker_time warm latency: {warm_ms:.2f} ms | "
        f"datetime: {data_rel['extracted']['datetime']}"
    )

    # Case with no temporal expression
    res_empty = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "ขอสอบถามราคาสินค้าครับ",
            "steps": [{"node": "ducker_time", "enabled": True, "config": {}}],
        },
    )
    assert res_empty.status_code == 200
    assert res_empty.json()["trace"][0]["status"] == "ok"
    assert res_empty.json()["extracted"]["datetime"] == []


def test_real_ducker_address_smoke_and_warm_latency() -> None:
    client = TestClient(app)

    nodes = client.get("/v1/nodes").json()
    addr_node = next(n for n in nodes if n["node_id"] == "ducker_address")
    assert addr_node["status"] == "ready", f"ducker_address failed: {addr_node.get('message')}"
    assert addr_node["rag_stage"] == "structure"
    assert addr_node["version"] == "305d0d3"
    assert addr_node["model"] == "DuckerMaster/DuckerAddress-Parse-Thai-Base (CRF)"

    payload = {
        "input_text": (
            "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
            "เขตคลองเตย กทม 10110"
        ),
        "steps": [{"node": "ducker_address", "enabled": True, "config": {}}],
    }

    assert client.post("/v1/pipeline/run", json=payload).status_code == 200

    t0 = time.perf_counter()
    res = client.post("/v1/pipeline/run", json=payload)
    warm_ms = (time.perf_counter() - t0) * 1000.0

    assert res.status_code == 200
    data = res.json()
    assert data["trace"][0]["status"] == "ok"
    assert data["final_text"] == payload["input_text"]
    assert data["extracted"]["address"] != {}
    print(
        f"\n[SMOKE] ducker_address warm latency: {warm_ms:.2f} ms | "
        f"address: {data['extracted']['address']}"
    )


def test_real_preset_regression() -> None:
    client = TestClient(app)
    ready_presets = [p for p in PRESETS if p.status == "ready"]

    for preset in ready_presets:
        steps = [s.model_dump() for s in preset.steps]
        for s in steps:
            if s["node"] == "ducker_time":
                s["config"] = {**s["config"], "reference_time": "2026-12-02T10:00:00+07:00"}

        for sample in preset.samples:
            res = client.post(
                "/v1/pipeline/run",
                json={"input_text": sample.input_text, "steps": steps},
            )
            assert res.status_code == 200
            data = res.json()
            assert len(data["trace"]) == len(steps)
            assert all(t["status"] == "ok" for t in data["trace"])


def test_real_order_sensitivity_and_3node_latency() -> None:
    client = TestClient(app)
    sample_text = (
        "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
        "เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง"
    )
    steps_order1 = [
        {"node": "ducker_address", "enabled": True, "config": {}},
        {
            "node": "ducker_time",
            "enabled": True,
            "config": {"reference_time": "2026-12-02T10:00:00+07:00"},
        },
        {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
    ]

    # Warmup
    res_warm = client.post(
        "/v1/pipeline/run",
        json={"input_text": sample_text, "steps": steps_order1},
    )
    assert res_warm.status_code == 200

    t0 = time.perf_counter()
    res1 = client.post(
        "/v1/pipeline/run",
        json={"input_text": sample_text, "steps": steps_order1},
    )
    total_warm_ms = (time.perf_counter() - t0) * 1000.0
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["extracted"]["address"] != {}
    assert len(data1["extracted"]["datetime"]) >= 1
    assert len(data1["extracted"]["pii"]) >= 1
    assert total_warm_ms < 1000.0, f"3-node warm latency exceeded 1s: {total_warm_ms:.2f} ms"
    print(f"\n[SMOKE] 3-node (address->time->pii) warm latency: {total_warm_ms:.2f} ms")

    # Order 2: pii -> address (address masked before extraction -> contract: address empty/reduced)
    res2 = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": sample_text,
            "steps": [
                {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
                {"node": "ducker_address", "enabled": True, "config": {}},
            ],
        },
    )
    assert res2.status_code == 200
    data2 = res2.json()
    assert len(data2["extracted"]["address"]) < len(data1["extracted"]["address"])


@pytest.mark.asyncio
async def test_real_concurrent_15_requests() -> None:
    transport = httpx.ASGITransport(app=app)
    payload = {
        "input_text": (
            "ส่งสินค้าให้ คุณสมมติ ใจดี 99/1 ซ.ทดสอบ 5 แขวงคลองเตย "
            "เขตคลองเตย กทม 10110 โทร 080-000-0001 นัดรับพรุ่งนี้ 10 โมง"
        ),
        "steps": [
            {"node": "ducker_address", "enabled": True, "config": {}},
            {
                "node": "ducker_time",
                "enabled": True,
                "config": {"reference_time": "2026-12-02T10:00:00+07:00"},
            },
            {"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}},
        ],
    }
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
        responses = await asyncio.gather(
            *[ac.post("/v1/pipeline/run", json=payload) for _ in range(15)]
        )
    assert all(r.status_code == 200 for r in responses)
    assert all(len(r.json()["trace"]) == 3 for r in responses)


def test_real_ducker_pii_subword_long_window_and_mask_mode() -> None:
    client = TestClient(app)

    # 1. Subword BIO healing: email must be masked completely, not truncated to 1 char
    res_email = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "ส่งพัสดุให้ คุณวราภรณ์ สุขใจ อีเมล waraporn@mail.com โทร 089-765-4321",
            "steps": [{"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}}],
        },
    )
    assert res_email.status_code == 200
    final_email = res_email.json()["final_text"]
    assert "waraporn@mail.com" not in final_email
    assert "araporn@mail.com" not in final_email
    assert "[EMAIL]" in final_email

    # 2. Sliding window (>416 tokens): PII near end of long text must still be masked
    long_text = ("ข้อมูลรายละเอียดสินค้าและเงื่อนไขการจัดส่งทั่วไป " * 35) + (
        "ติดต่อ คุณสมชาย ใจดี โทร 081-234-5678 อีเมล somchai@mail.com"
    )
    res_long = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": long_text,
            "steps": [{"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "tag"}}],
        },
    )
    assert res_long.status_code == 200
    final_long = res_long.json()["final_text"]
    assert "081-234-5678" not in final_long
    assert "somchai@mail.com" not in final_long
    assert "[PHONE]" in final_long

    # 3. mask_mode="redact"
    res_redact = client.post(
        "/v1/pipeline/run",
        json={
            "input_text": "โทร 081-234-5678",
            "steps": [{"node": "ducker_pii", "enabled": True, "config": {"mask_mode": "redact"}}],
        },
    )
    assert res_redact.status_code == 200
    assert "[REDACTED]" in res_redact.json()["final_text"]
    assert "081-234-5678" not in res_redact.json()["final_text"]
