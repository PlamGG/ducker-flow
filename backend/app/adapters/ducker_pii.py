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
from app.schemas import NodeStatus, PipelineEnvelope, RagStage

HF_REPO_ID = "DuckerMaster/DuckerPII-Thai-Base"
HF_REVISION = "fccf4757e95b7b08fa874c29d30f7ce482a2a8ba"
MAX_SEQ_LEN = 416


class DuckerPIIAdapter(BaseNodeAdapter):
    """Always-On ONNX INT8 adapter for Thai PII detection & masking."""

    node_id = "ducker_pii"
    rag_stage: RagStage = "protect"
    version = HF_REVISION
    model = f"{HF_REPO_ID} (onnx/model_int8.onnx)"
    status: NodeStatus = "ready"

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

    def _predict_sync(self, text: str) -> tuple[str, list[dict[str, Any]]]:
        if not text.strip():
            return text, []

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

        spans: list[tuple[int, int, str]] = []
        cur_start: int | None = None
        cur_end: int | None = None
        cur_type: str | None = None

        for idx, (pred_id, offset, is_special) in enumerate(
            zip(pred_ids, encoding.offsets, encoding.special_tokens_mask)
        ):
            if is_special or offset == (0, 0):
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    spans.append((cur_start, cur_end, cur_type))
                    cur_start = cur_end = cur_type = None
                continue

            label = self._id2label.get(pred_id, "O")
            if label.startswith("B-"):
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    spans.append((cur_start, cur_end, cur_type))
                cur_type = label[2:]
                cur_start, cur_end = offset
            elif label.startswith("I-") and cur_type == label[2:]:
                cur_end = offset[1]
            else:
                if cur_type is not None and cur_start is not None and cur_end is not None:
                    spans.append((cur_start, cur_end, cur_type))
                    cur_start = cur_end = cur_type = None

        if cur_type is not None and cur_start is not None and cur_end is not None:
            spans.append((cur_start, cur_end, cur_type))

        if not spans:
            return text, []

        masked_parts: list[str] = []
        pii_items: list[dict[str, Any]] = []
        last_idx = 0
        for start, end, ent_type in spans:
            if start < last_idx:
                continue
            masked_parts.append(text[last_idx:start])
            masked_parts.append(f"[{ent_type}]")
            pii_items.append({"type": ent_type, "span": text[start:end]})
            last_idx = end
        masked_parts.append(text[last_idx:])

        return "".join(masked_parts), pii_items

    async def run(self, envelope: PipelineEnvelope, config: dict[str, Any]) -> PipelineEnvelope:
        loop = asyncio.get_running_loop()
        masked_text, pii_items = await loop.run_in_executor(
            None, self._predict_sync, envelope.current_text
        )
        envelope.current_text = masked_text
        envelope.extracted.pii.extend(pii_items)
        return envelope
