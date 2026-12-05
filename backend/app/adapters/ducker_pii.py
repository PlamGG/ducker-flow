import asyncio
import json
import os
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer

from app.adapters.base import BaseNodeAdapter
from app.schemas import NodeCatalogMeta, NodeStatus, PipelineEnvelope, RagStage

HF_REPO_ID = "DuckerMaster/DuckerPII-Thai-Base"
HF_REVISION = "fccf4757e95b7b08fa874c29d30f7ce482a2a8ba"
MAX_SEQ_LEN = 416
WINDOW_CHARS = 350
WINDOW_STRIDE = 250
CONTIGUOUS_ENTITY_TYPES = frozenset({"EMAIL", "PHONE", "ID_CARD", "BANK_ACC"})


class DuckerPIIAdapter(BaseNodeAdapter):
    """Always-On ONNX INT8 adapter for Thai PII detection & masking."""

    node_id = "ducker_pii"
    rag_stage: RagStage = "protect"
    version = HF_REVISION
    model = f"{HF_REPO_ID} (onnx/model_int8.onnx)"
    status: NodeStatus = "ready"
    catalog_meta = NodeCatalogMeta(
        th_name="ปกปิดข้อมูลส่วนตัว",
        brand="DuckerPII",
        project_name="DuckerPII-Thai-Base",
        what_it_does=(
            "ตรวจจับและปิดบังข้อมูลส่วนบุคคลภาษาไทย "
            "(ชื่อ, เบอร์โทร, อีเมล, ที่อยู่, เลขบัตร) ด้วย ONNX INT8"
        ),
        example_before="คุณสมมติ โทร 080-000-0001",
        example_after="[NAME] โทร [PHONE]",
        metric="Span F1 0.9954 · ~50.4ms",
        latency_ms=50.4,
        model_slug="duckerpii-onnx-int8",
        seat_type="middle",
        default_slot=0,
        links={
            "github": "https://github.com/PlamGG/DuckerPII-Thai-Gateway",
            "huggingface": "https://huggingface.co/DuckerMaster/DuckerPII-Thai-Base",
            "dataset": "https://huggingface.co/datasets/DuckerMaster/Thai-PII-Synthetic",
        },
    )

    def __init__(self) -> None:
        intra_threads = int(os.getenv("ORT_INTRA_OP_THREADS", "2"))

        backend_root = Path(__file__).resolve().parents[2]
        local_dir = Path(
            os.getenv("DUCKER_PII_LOCAL_DIR", "").strip()
            or str(backend_root / "models" / "ducker_pii")
        )
        local_model = local_dir / "model_int8.onnx"
        local_tokenizer = local_dir / "tokenizer.json"
        local_config = local_dir / "config.json"

        if local_model.is_file() and local_tokenizer.is_file() and local_config.is_file():
            model_path = str(local_model)
            tokenizer_path = str(local_tokenizer)
            config_path = str(local_config)
        else:
            model_path = hf_hub_download(
                repo_id=HF_REPO_ID,
                filename="onnx/model_int8.onnx",
                revision=HF_REVISION,
            )
            tokenizer_path = hf_hub_download(
                repo_id=HF_REPO_ID,
                filename="tokenizer.json",
                revision=HF_REVISION,
            )
            config_path = hf_hub_download(
                repo_id=HF_REPO_ID,
                filename="config.json",
                revision=HF_REVISION,
            )

        with open(config_path, "r", encoding="utf-8") as f:
            cfg = json.load(f)
        self._id2label: dict[int, str] = {int(k): v for k, v in cfg["id2label"].items()}

        self._tokenizer = Tokenizer.from_file(tokenizer_path)
        self._tokenizer.enable_truncation(max_length=MAX_SEQ_LEN)

        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = intra_threads
        sess_opts.inter_op_num_threads = 1
        self._session = ort.InferenceSession(
            model_path,
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self._input_names = {inp.name for inp in self._session.get_inputs()}

    def _decode_window_spans(self, text: str) -> list[tuple[int, int, str]]:
        encoding = self._tokenizer.encode(text)
        input_ids = np.array([encoding.ids], dtype=np.int64)
        attention_mask = np.array([encoding.attention_mask], dtype=np.int64)

        ort_inputs: dict[str, np.ndarray] = {
            "input_ids": input_ids,
            "attention_mask": attention_mask,
        }
        if "token_type_ids" in self._input_names:
            ort_inputs["token_type_ids"] = np.zeros_like(input_ids, dtype=np.int64)

        logits = self._session.run(None, ort_inputs)[0][0]
        pred_ids = np.argmax(logits, axis=-1).tolist()

        raw_spans: list[tuple[int, int, str]] = []
        cur_start: int | None = None
        cur_end: int | None = None
        cur_type: str | None = None

        for pred_id, offset, is_special in zip(
            pred_ids, encoding.offsets, encoding.special_tokens_mask
        ):
            if is_special or offset == (0, 0):
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    raw_spans.append((cur_start, cur_end, cur_type))
                    cur_start = cur_end = cur_type = None
                continue

            label = self._id2label.get(pred_id, "O")
            if label.startswith("B-"):
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    raw_spans.append((cur_start, cur_end, cur_type))
                cur_type = label[2:]
                cur_start, cur_end = offset
            elif label.startswith("I-"):
                ent_type = label[2:]
                if cur_type == ent_type and cur_end is not None:
                    cur_end = max(cur_end, offset[1])
                elif (
                    cur_type is not None
                    and cur_start is not None
                    and cur_end is not None
                    and offset[0] <= cur_end
                    and not any(ch.isspace() for ch in text[cur_start : offset[1]])
                ):
                    cur_end = max(cur_end, offset[1])
                else:
                    if cur_type is not None and cur_start is not None and cur_end is not None:
                        raw_spans.append((cur_start, cur_end, cur_type))
                    cur_type = ent_type
                    cur_start, cur_end = offset
            else:
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    raw_spans.append((cur_start, cur_end, cur_type))
                    cur_start = cur_end = cur_type = None

        if cur_type is not None and cur_start is not None and cur_end is not None:
            raw_spans.append((cur_start, cur_end, cur_type))

        return self._heal_contiguous_spans(text, raw_spans)

    @staticmethod
    def _heal_contiguous_spans(
        text: str, spans: list[tuple[int, int, str]]
    ) -> list[tuple[int, int, str]]:
        """Merge subword splits inside a single non-whitespace token (e.g. EMAIL)."""
        if len(spans) < 2:
            return spans

        healed: list[tuple[int, int, str]] = []
        i = 0
        while i < len(spans):
            s_i, e_i, t_i = spans[i]
            if t_i in CONTIGUOUS_ENTITY_TYPES:
                merged_until = i
                for j in range(i + 1, len(spans)):
                    s_j, e_j, t_j = spans[j]
                    if any(ch.isspace() for ch in text[s_i:e_j]):
                        break
                    if t_j == t_i:
                        e_i = max(e_i, e_j)
                        merged_until = j
                healed.append((s_i, e_i, t_i))
                i = merged_until + 1
            else:
                healed.append((s_i, e_i, t_i))
                i += 1
        return healed

    @staticmethod
    def _merge_window_spans(spans: list[tuple[int, int, str]]) -> list[tuple[int, int, str]]:
        """Deduplicate and merge overlapping spans from sliding windows."""
        if not spans:
            return []
        ordered = sorted(spans, key=lambda x: (x[0], -(x[1] - x[0])))
        merged: list[tuple[int, int, str]] = []
        for start, end, ent_type in ordered:
            if not merged:
                merged.append((start, end, ent_type))
                continue
            prev_s, prev_e, prev_t = merged[-1]
            if start <= prev_e:
                if ent_type == prev_t:
                    merged[-1] = (prev_s, max(prev_e, end), prev_t)
                elif (end - start) > (prev_e - prev_s):
                    merged[-1] = (start, end, ent_type)
            else:
                merged.append((start, end, ent_type))
        return merged

    @staticmethod
    def _format_replacement(ent_type: str, span_text: str, mask_mode: str) -> str:
        if mask_mode == "redact":
            return "[REDACTED]"
        if mask_mode in ("block", "char"):
            return "█" * max(len(span_text), 1)
        return f"[{ent_type}]"

    def _predict_sync(
        self, text: str, mask_mode: str = "tag"
    ) -> tuple[str, list[dict[str, Any]]]:
        if not text.strip():
            return text, []

        if len(text) <= WINDOW_CHARS:
            spans = self._decode_window_spans(text)
        else:
            all_spans: list[tuple[int, int, str]] = []
            pos = 0
            n = len(text)
            while pos < n:
                end = min(pos + WINDOW_CHARS, n)
                if end < n:
                    ws = text.rfind(" ", pos + WINDOW_STRIDE, end)
                    if ws > pos:
                        end = ws + 1
                chunk_spans = self._decode_window_spans(text[pos:end])
                for s, e, ent_type in chunk_spans:
                    all_spans.append((pos + s, pos + e, ent_type))
                if end >= n:
                    break
                next_pos = max(pos + WINDOW_STRIDE, end - (WINDOW_CHARS - WINDOW_STRIDE))
                if next_pos <= pos:
                    next_pos = end
                ws_start = text.rfind(" ", pos, next_pos)
                if ws_start > pos:
                    next_pos = ws_start + 1
                pos = next_pos
            spans = self._merge_window_spans(all_spans)

        if not spans:
            return text, []

        masked_parts: list[str] = []
        pii_items: list[dict[str, Any]] = []
        last_idx = 0
        for start, end, ent_type in spans:
            if start < last_idx:
                continue
            span_text = text[start:end]
            masked_parts.append(text[last_idx:start])
            masked_parts.append(self._format_replacement(ent_type, span_text, mask_mode))
            pii_items.append({"type": ent_type, "span": span_text})
            last_idx = end
        masked_parts.append(text[last_idx:])

        return "".join(masked_parts), pii_items

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        mask_mode = str(config.get("mask_mode", "tag") or "tag").strip().lower()
        loop = asyncio.get_running_loop()
        masked_text, pii_items = await loop.run_in_executor(
            None, self._predict_sync, envelope.current_text, mask_mode
        )
        envelope.current_text = masked_text
        envelope.extracted.pii.extend(pii_items)
        return envelope
