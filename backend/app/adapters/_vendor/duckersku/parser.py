"""Production SKUParser using ONNX Runtime + Rust tokenizers (Zero torch/transformers)."""

import json
import re
import time
import unicodedata
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from duckersku.baseline import RegexBaselineParser
from duckersku.normalizer import normalize_text, normalize_units


class SKUParser:
    """Thai E-Commerce SKU Attribute Parser."""

    def __init__(
        self,
        model_dir: str | Path = "Thai-Ecommerce-SKU-Parser/artifacts/onnx/wangchanberta",
        model_file: str = "model_selective_int8.onnx",
        intra_op_num_threads: int = 4,
        max_length: int = 128,
        hybrid: bool = False,
        min_score: float | dict[str, float] | None = None,
    ) -> None:
        self.model_dir = Path(model_dir)
        self.max_length = max_length
        self.hybrid = hybrid
        if min_score is None:
            self.min_score: float | dict[str, float] = (
                {"Color": 0.50, "Unit": 0.50, "Gender": 0.50, "Brand": 0.65, "Quantity": 0.65, "Material": 0.80, "Size": 0.90}
                if hybrid else 0.0
            )
        else:
            self.min_score = min_score
        self.regex_parser = RegexBaselineParser() if hybrid else None

        config = json.loads((self.model_dir / "config.json").read_text(encoding="utf-8"))
        self.id2label: dict[int, str] = {int(k): v for k, v in config["id2label"].items()}

        self.tokenizer = Tokenizer.from_file(str(self.model_dir / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=self.max_length)

        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        opts.intra_op_num_threads = intra_op_num_threads
        opts.inter_op_num_threads = 1

        self.session = ort.InferenceSession(
            str(self.model_dir / model_file),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )

    def _decode_spans(self, norm_text: str, offsets: list[tuple[int, int]], logits: np.ndarray) -> list[dict]:
        probs = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
        probs = probs / np.sum(probs, axis=-1, keepdims=True)
        pred_ids = np.argmax(logits, axis=-1)

        spans: list[dict] = []
        cur: dict | None = None

        for idx, ((start, end), pred_id) in enumerate(zip(offsets, pred_ids)):
            if start == end:
                continue
            # Skip standalone SentencePiece metaspace prefix tokens overlapping the next token
            if idx + 1 < len(offsets) and start == offsets[idx + 1][0] and end < offsets[idx + 1][1]:
                continue
            label = self.id2label.get(int(pred_id), "O")
            score = float(probs[idx, int(pred_id)])

            if label == "O":
                if cur is not None:
                    spans.append(cur)
                    cur = None
                continue

            prefix, ent = label.split("-", 1)
            if cur is not None and cur["entity"] == ent and (prefix == "I" or start < cur["end"]):
                cur["end"] = max(cur["end"], end)
                cur["scores"].append(score)
            else:
                if cur is not None:
                    spans.append(cur)
                cur = {
                    "entity": ent,
                    "start": start,
                    "end": end,
                    "scores": [score],
                }

        if cur is not None:
            spans.append(cur)

        final_spans = []
        n_len = len(norm_text)
        for sp in spans:
            s, e = sp["start"], sp["end"]
            while s < e and norm_text[s].isspace():
                s += 1
            while e > s and norm_text[e - 1].isspace():
                e -= 1
            if s >= e:
                continue
            # Word-Boundary Snapping for ASCII alphanumeric words
            while s > 0 and norm_text[s].isascii() and norm_text[s].isalnum() and norm_text[s - 1].isascii() and norm_text[s - 1].isalnum():
                s -= 1
            while e < n_len and norm_text[e - 1].isascii() and norm_text[e - 1].isalnum() and norm_text[e].isascii() and norm_text[e].isalnum():
                e += 1
            txt = norm_text[s:e]
            # Sanity filters for ONNX spans
            if all(unicodedata.category(ch).startswith(("M", "P", "S")) for ch in txt):
                continue
            ent = sp["entity"]
            if ent == "Material" and re.fullmatch(r"\d+(?:\.\d+)?%?", txt):
                continue
            if ent == "Size" and re.fullmatch(r"\d+(?:\.\d+)?\s*[wW]", txt):
                continue
            if ent == "Brand" and (len(txt) < 2 or txt.upper() in {"LED", "USB"}):
                continue

            score = round(sum(sp["scores"]) / len(sp["scores"]), 4)
            thresh = self.min_score.get(ent, 0.0) if isinstance(self.min_score, dict) else self.min_score
            if score < thresh:
                continue
            final_spans.append({
                "entity": ent,
                "text": txt,
                "start": s,
                "end": e,
                "score": score,
                "source": "onnx",
            })
        return final_spans

    def _merge_hybrid(self, norm_text: str, onnx_spans: list[dict]) -> list[dict]:
        if not self.hybrid or self.regex_parser is None:
            return onnx_spans
        regex_spans = self.regex_parser.parse(norm_text)["spans"]
        for rs in regex_spans:
            rs["source"] = "regex"
        merged = list(regex_spans)
        for os_sp in onnx_spans:
            if not any(not (os_sp["end"] <= rs["start"] or os_sp["start"] >= rs["end"]) for rs in regex_spans):
                merged.append(os_sp)
        merged.sort(key=lambda s: s["start"])
        return merged

    def _format_output(self, raw_text: str, norm_text: str, spans: list[dict], latency_ms: float) -> dict:
        attrs: dict[str, list[str]] = {
            "brand": [], "color": [], "size": [], "material": [],
            "gender": [], "quantity": [], "unit": [],
        }
        for sp in spans:
            key = sp["entity"].lower()
            if key in attrs and sp["text"] not in attrs[key]:
                attrs[key].append(sp["text"])

        return {
            "raw_text": raw_text,
            "normalized_text": norm_text,
            "attributes": attrs,
            "normalized_units": normalize_units(norm_text, spans),
            "spans": spans,
            "latency_ms": round(latency_ms, 2),
        }

    def parse(self, raw_text: str) -> dict:
        return self.parse_batch([raw_text], batch_size=1)[0]

    def parse_batch(self, texts: list[str], batch_size: int = 32) -> list[dict]:
        results: list[dict] = []
        for i in range(0, len(texts), batch_size):
            chunk = texts[i : i + batch_size]
            t0 = time.perf_counter()
            import unicodedata
            norms = [unicodedata.normalize("NFC", t) for t in chunk]
            encs = self.tokenizer.encode_batch(norms)

            max_seq = max(len(e.ids) for e in encs)
            pad_id = self.tokenizer.token_to_id("<pad>") or 1
            input_ids = np.full((len(chunk), max_seq), pad_id, dtype=np.int64)
            attention_mask = np.zeros((len(chunk), max_seq), dtype=np.int64)

            for r, e in enumerate(encs):
                n = len(e.ids)
                input_ids[r, :n] = e.ids
                attention_mask[r, :n] = e.attention_mask

            logits_batch = self.session.run(
                None, {"input_ids": input_ids, "attention_mask": attention_mask}
            )[0]
            total_ms = (time.perf_counter() - t0) * 1000.0
            per_item_ms = total_ms / len(chunk)

            for raw, norm, enc, logits in zip(chunk, norms, encs, logits_batch):
                spans = self._decode_spans(norm, enc.offsets, logits[: len(enc.ids)])
                spans = self._merge_hybrid(norm, spans)
                results.append(self._format_output(raw, norm, spans, per_item_ms))
        return results
