import asyncio
import logging
import os
import tempfile
import time
import uuid

os.environ.setdefault("HF_HOME", os.path.join(tempfile.gettempdir(), "hf_cache"))
os.environ.setdefault("PYTHAINLP_DATA_DIR", os.path.join(tempfile.gettempdir(), "pythainlp-data"))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.presets import PRESETS
from app.registry import registry
from app.schemas import (
    NodeInfo,
    PipelineEnvelope,
    PipelineRunRequest,
    PipelineRunResponse,
    PresetInfo,
    TraceItem,
)

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("duckerflow")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip() and origin.strip() != "*"
]
RATE_LIMIT = os.getenv("RATE_LIMIT", "20/minute")
PIPELINE_TIMEOUT_S = float(os.getenv("PIPELINE_TIMEOUT_S", "15.0"))
NODE_TIMEOUT_S = float(os.getenv("NODE_TIMEOUT_S", "5.0"))

limiter = Limiter(key_func=get_remote_address)
pipeline_semaphore = asyncio.Semaphore(2)

app = FastAPI(
    title="DuckerFlow API",
    version="0.1.0",
    description="Modular Thai NLP & PDPA-Safe RAG Pipeline Studio (Data Preparation Layer)",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["http://localhost:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)


@app.get("/v1/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/nodes", response_model=list[NodeInfo])
async def list_nodes() -> list[NodeInfo]:
    return registry.list_nodes()


@app.get("/v1/presets", response_model=list[PresetInfo])
async def list_presets() -> list[PresetInfo]:
    return PRESETS


async def _execute_pipeline(
    request_id: str,
    payload: PipelineRunRequest,
) -> tuple[PipelineEnvelope, list[TraceItem]]:
    envelope = PipelineEnvelope(
        raw_input_text=payload.input_text,
        current_text=payload.input_text,
    )
    trace: list[TraceItem] = []

    for idx, step in enumerate(payload.steps, start=1):
        if not step.enabled:
            continue

        adapter = registry.get(step.node)
        if adapter is None or adapter.status == "unavailable":
            reason = adapter.message if adapter else "Node not found in registry"
            trace.append(
                TraceItem(
                    step=idx,
                    node=step.node,
                    status="unavailable",
                    latency_ms=0.0,
                    fallback_used=False,
                    text_changed=False,
                    error=reason or "Coming soon",
                )
            )
            logger.info(
                "request_id=%s node=%s latency_ms=0.0 status=unavailable",
                request_id,
                step.node,
            )
            continue

        before_text = envelope.current_text
        t0 = time.perf_counter()
        try:
            envelope = await adapter.run_with_timeout(
                envelope, step.config, timeout_s=NODE_TIMEOUT_S
            )
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            text_changed = envelope.current_text != before_text
            trace.append(
                TraceItem(
                    step=idx,
                    node=step.node,
                    status="ok",
                    latency_ms=latency_ms,
                    fallback_used=False,
                    text_changed=text_changed,
                    error=None,
                )
            )
            logger.info(
                "request_id=%s node=%s latency_ms=%.2f status=ok",
                request_id,
                step.node,
                latency_ms,
            )
        except asyncio.TimeoutError:
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            trace.append(
                TraceItem(
                    step=idx,
                    node=step.node,
                    status="error",
                    latency_ms=latency_ms,
                    fallback_used=False,
                    text_changed=False,
                    error="Node execution timed out",
                )
            )
            logger.warning(
                "request_id=%s node=%s latency_ms=%.2f status=error",
                request_id,
                step.node,
                latency_ms,
            )
        except Exception as exc:
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            trace.append(
                TraceItem(
                    step=idx,
                    node=step.node,
                    status="error",
                    latency_ms=latency_ms,
                    fallback_used=False,
                    text_changed=False,
                    error=type(exc).__name__,
                )
            )
            logger.error(
                "request_id=%s node=%s latency_ms=%.2f status=error",
                request_id,
                step.node,
                latency_ms,
            )

    return envelope, trace


@app.post("/v1/pipeline/run", response_model=PipelineRunResponse)
@limiter.limit(RATE_LIMIT)
async def run_pipeline(request: Request, payload: PipelineRunRequest) -> PipelineRunResponse:
    request_id = f"df_{uuid.uuid4().hex[:8]}"
    t0 = time.perf_counter()

    async with pipeline_semaphore:
        try:
            envelope, trace = await asyncio.wait_for(
                _execute_pipeline(request_id, payload),
                timeout=PIPELINE_TIMEOUT_S,
            )
        except asyncio.TimeoutError:
            envelope = PipelineEnvelope(
                raw_input_text=payload.input_text,
                current_text=payload.input_text,
            )
            trace = [
                TraceItem(
                    step=1,
                    node=payload.steps[0].node,
                    status="error",
                    latency_ms=round((time.perf_counter() - t0) * 1000.0, 2),
                    fallback_used=False,
                    text_changed=False,
                    error="Pipeline execution timed out",
                )
            ]

    total_latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return PipelineRunResponse(
        request_id=request_id,
        total_latency_ms=total_latency_ms,
        raw_input_text=envelope.raw_input_text,
        current_text=envelope.current_text,
        final_text=envelope.current_text,
        chunks=envelope.chunks,
        extracted=envelope.extracted,
        trace=trace,
    )
