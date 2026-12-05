import asyncio
import logging
import os
import tempfile
import time
import uuid

os.environ.setdefault("HF_HOME", os.path.join(tempfile.gettempdir(), "hf_cache"))
os.environ.setdefault("PYTHAINLP_DATA_DIR", os.path.join(tempfile.gettempdir(), "pythainlp-data"))

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse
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
    SingleNodeRunRequest,
    StepConfig,
    TraceItem,
    is_known_node_id,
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
EXPOSE_UNAVAILABLE = (
    os.getenv("DUCKER_EXPOSE_UNAVAILABLE", "").strip().lower() in {"1", "true", "yes"}
)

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


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def root_status_page() -> HTMLResponse:
    nodes = [
        n for n in registry.list_nodes() if EXPOSE_UNAVAILABLE or n.status == "ready"
    ]
    rows_html = "\n".join(
        f"<tr>"
        f"<td><code>{n.node_id}</code></td>"
        f"<td>{n.rag_stage}</td>"
        f"<td><span class='badge {'ok' if n.status == 'ready' else 'soon'}'>{n.status}</span></td>"
        f"<td><code>{n.version[:12]}</code></td>"
        f"</tr>"
        for n in nodes
    )
    html = f"""<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>DuckerFlow API — Status</title>
  <style>
    body {{
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 780px; margin: 40px auto; padding: 0 16px;
      color: #1F1B2E; background: #FAFAFC;
    }}
    .card {{
      background: #fff; border: 1px solid #E7E5EF;
      border-radius: 12px; padding: 20px; margin-bottom: 16px;
    }}
    h1 {{ margin: 0 0 6px; font-size: 22px; }}
    p {{ margin: 0 0 12px; color: #6B6880; font-size: 14px; }}
    .actions {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }}
    a.btn {{
      display: inline-block; padding: 8px 14px; border-radius: 8px;
      text-decoration: none; font-size: 13px; font-weight: 600;
    }}
    a.primary {{ background: #9333EA; color: #fff; }}
    a.secondary {{ background: #F3E8FF; color: #4C1D95; border: 1px solid #E9D5FF; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
    th, td {{ text-align: left; padding: 8px 10px; border-bottom: 1px solid #E7E5EF; }}
    th {{ color: #6B6880; font-weight: 600; }}
    .badge {{ padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }}
    .ok {{ background: #ECFDF5; color: #16A34A; }}
    .soon {{ background: #F4F4F5; color: #6B6880; }}
    code {{ background: #F4F4F5; padding: 2px 5px; border-radius: 4px; font-size: 12px; }}
  </style>
</head>
<body>
  <div class="card">
    <h1>DuckerFlow API <span class="badge ok">online</span></h1>
    <p>Modular Thai NLP &amp; RAG Pipeline Backend (v0.1.0)</p>
    <div class="actions">
      <a class="btn primary" href="/docs">Swagger UI (/docs)</a>
      <a class="btn secondary" href="/redoc">ReDoc (/redoc)</a>
      <a class="btn secondary" href="/v1/health">Health (/v1/health)</a>
      <a class="btn secondary" href="/v1/nodes">Nodes (/v1/nodes)</a>
    </div>
  </div>
  <div class="card">
    <h2 style="margin:0 0 10px;font-size:16px;">Node Registry</h2>
    <table>
      <thead><tr><th>Node ID</th><th>Stage</th><th>Status</th><th>Version</th></tr></thead>
      <tbody>{rows_html}</tbody>
    </table>
    <p style="margin-top:12px;">
      เรียกใช้แบบต่อท่อ: <code>POST /v1/pipeline/run</code> ·
      เรียกใช้รายตัว: <code>POST /v1/nodes/{{node_id}}/run</code>
    </p>
  </div>
</body>
</html>"""
    return HTMLResponse(content=html)


@app.get("/v1/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/nodes", response_model=list[NodeInfo])
async def list_nodes() -> list[NodeInfo]:
    nodes = registry.list_nodes()
    if EXPOSE_UNAVAILABLE:
        return nodes
    return [
        n
        if n.status == "ready"
        else n.model_copy(
            update={
                "version": "pending",
                "model": "Coming soon",
                "message": "Coming soon",
                "catalog": None,
            }
        )
        for n in nodes
    ]


@app.get("/v1/presets", response_model=list[PresetInfo])
async def list_presets() -> list[PresetInfo]:
    if EXPOSE_UNAVAILABLE:
        return PRESETS
    return [
        p
        if p.status == "ready"
        else p.model_copy(
            update={"description": "Coming soon", "samples": [], "steps": []}
        )
        for p in PRESETS
    ]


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
            reason = (
                (adapter.message if adapter else "Unknown node")
                if EXPOSE_UNAVAILABLE
                else "Coming soon"
            )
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


@app.post("/v1/nodes/{node_id}/run", response_model=PipelineRunResponse)
@limiter.limit(RATE_LIMIT)
async def run_single_node(
    request: Request,
    node_id: str,
    payload: SingleNodeRunRequest,
) -> PipelineRunResponse:
    """Run a single DuckerFlow node directly by node_id."""
    if not is_known_node_id(node_id):
        raise HTTPException(
            status_code=404,
            detail="Unknown node",
        )
    pipeline_req = PipelineRunRequest(
        input_text=payload.input_text,
        steps=[StepConfig(node=node_id, enabled=True, config=payload.config)],
    )
    return await run_pipeline(request, pipeline_req)
