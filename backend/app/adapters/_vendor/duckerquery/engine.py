"""QueryEngine: 2-Tier Sync/Async Thai Query Autocomplete & Rewriting Engine."""

from __future__ import annotations

import asyncio
import gzip
import hashlib
import json
import os
import re
import time
import unicodedata
from collections import OrderedDict
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Literal, Sequence

from pythainlp.tokenize import word_tokenize

from duckerquery.kasemanee import KasemaneeMapper
from duckerquery.trie import DomainIndex

Tier2Mode = Literal["FIX", "REWRITE", "NEXT_Q"]


class QueryEngine:
    """Zero-Configuration Domain-Adaptive Query Engine (Tier 1 CPU Fast-Path + Tier 2 GGUF)."""

    def __init__(
        self,
        repo_id: str | None = None,
        filename: str | None = None,
        model_path: str | None = None,
        cache_size: int = 2048,
        max_terms: int = 50_000,
        top_k_cache: int = 10,
        n_threads: int = 4,
        n_threads_batch: int | None = None,
        n_gpu_layers: int = 0,
        flash_attn: bool = False,
    ) -> None:
        self.repo_id = repo_id
        self.filename = filename
        self.model_path = model_path
        self.cache_size = cache_size
        self.n_threads = n_threads
        self.n_threads_batch = n_threads_batch if n_threads_batch is not None else self.n_threads
        self.n_gpu_layers = n_gpu_layers
        self.flash_attn = flash_attn

        self._index = DomainIndex(max_terms=max_terms, top_k_cache=top_k_cache)
        self._kasemanee = KasemaneeMapper()
        self._lru_cache: OrderedDict[tuple[str, int, int], dict[str, Any]] = OrderedDict()
        self._tier2_cache: OrderedDict[tuple[str, str, str], dict[str, Any]] = OrderedDict()
        self._llm: Any = None

    @property
    def num_indexed_terms(self) -> int:
        return self._index.num_terms

    def fit(self, documents: Sequence[str], weights: Sequence[float] | None = None) -> "QueryEngine":
        """Index domain documents into Pre-computed Top-K Trie and Suffix Index."""
        self._index.fit(documents, weights=weights)
        self._kasemanee.add_domain_en_words(self._index.en_vocab)
        self._lru_cache.clear()
        self._tier2_cache.clear()
        return self

    def clear_cache(self) -> None:
        """Clear Tier 1 and Tier 2 in-memory LRU caches (useful for cold cache-miss benchmarking)."""
        self._lru_cache.clear()
        self._tier2_cache.clear()

    def save(self, path: str | Path) -> Path:
        """Persist fitted Tier 1 index and metadata as UTF-8 JSON (or .json.gz)."""
        if not self._index.is_fitted:
            raise RuntimeError("Cannot save QueryEngine before calling fit().")

        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = self._index.to_dict()
        payload["engine_config"] = {
            "cache_size": self.cache_size,
            "n_threads": self.n_threads,
        }
        serialized = json.dumps(payload, ensure_ascii=False)
        if target.suffix.lower() == ".gz":
            with gzip.open(target, "wt", encoding="utf-8") as fh:
                fh.write(serialized)
        else:
            target.write_text(serialized, encoding="utf-8")
        return target

    @classmethod
    def load(cls, path: str | Path, **kwargs: Any) -> "QueryEngine":
        """Load persisted Tier 1 index from .json or .json.gz, optionally attaching Tier 2."""
        source = Path(path)
        try:
            if source.suffix.lower() == ".gz":
                with gzip.open(source, "rt", encoding="utf-8") as fh:
                    data = json.load(fh)
            else:
                data = json.loads(source.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError) as exc:
            raise ValueError(f"Failed to load QueryEngine index from {source}: {exc}") from exc

        index = DomainIndex.from_dict(data)
        saved_cfg = data.get("engine_config") if isinstance(data.get("engine_config"), dict) else {}
        init_kwargs: dict[str, Any] = {
            "cache_size": saved_cfg.get("cache_size", 2048),
            "n_threads": saved_cfg.get("n_threads", 4),
            "max_terms": index.max_terms,
            "top_k_cache": index.top_k_cache,
        }
        init_kwargs.update(kwargs)

        engine = cls(**init_kwargs)
        engine._index = index
        engine._kasemanee.add_domain_en_words(index.en_vocab)
        engine._lru_cache.clear()
        engine._tier2_cache.clear()
        return engine

    def suggest(self, query: str, top_k: int = 5) -> dict[str, Any]:
        """Tier 1 Synchronous Fast-Path (< 10 ms) for autocomplete and layout typo fix."""
        t0 = time.perf_counter()
        raw_query = query
        norm_input = unicodedata.normalize("NFC", query).strip()

        cache_key = (norm_input, top_k, self._index.version)
        cached = self._lru_cache.get(cache_key)
        if cached is not None:
            self._lru_cache.move_to_end(cache_key)
            res = dict(cached)
            res["query"] = raw_query
            res["latency_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
            res["cache_hit"] = True
            return res

        normalized_query, detected_issue = self._kasemanee.normalize_query(norm_input)

        suggestions = self._index.prefix_search(normalized_query, top_k=top_k)
        if len(suggestions) < top_k:
            seen_texts = {s["text"] for s in suggestions}
            for item in self._index.suffix_search(normalized_query, top_k=top_k):
                if item["text"] not in seen_texts:
                    suggestions.append(item)
                    seen_texts.add(item["text"])
                    if len(suggestions) >= top_k:
                        break

        if not suggestions:
            suggestions = self._index.fuzzy_search(normalized_query, top_k=top_k, max_dist=2)
            if suggestions and detected_issue is None:
                detected_issue = "typo_fuzzy_match"

        # Cascaded Confidence Gate: route to Tier 2 only when Tier 1 has no strong match
        top_score = suggestions[0]["score"] if suggestions else 0.0
        needs_tier2 = top_score < 0.45

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        result: dict[str, Any] = {
            "query": raw_query,
            "detected_issue": detected_issue,
            "normalized_query": normalized_query,
            "suggestions": suggestions[:top_k],
            "tier": "tier1_sync",
            "latency_ms": latency_ms,
            "needs_tier2": needs_tier2,
            "cache_hit": False,
        }

        if self.cache_size > 0:
            self._lru_cache[cache_key] = dict(result)
            if len(self._lru_cache) > self.cache_size:
                self._lru_cache.popitem(last=False)

        return result

    def _ensure_llm(self) -> Any:
        """Lazy-load llama-cpp-python model on first Tier 2 invocation."""
        if self._llm is not None:
            return self._llm

        if not self.model_path and not (self.repo_id and self.filename):
            raise RuntimeError(
                "Tier 2 model is not configured (running in Tier-1 Only mode). "
                "Provide `model_path` or both `repo_id` and `filename` to QueryEngine() "
                "or QueryEngine.load() to enable Tier 2."
            )

        try:
            from llama_cpp import Llama
        except ImportError as exc:
            raise RuntimeError(
                "llama-cpp-python is required for Tier 2 process()/aprocess(). "
                "Install with: pip install 'duckerquery[tier2]'"
            ) from exc

        if self.model_path:
            self._llm = Llama(
                model_path=self.model_path,
                n_ctx=1024,
                n_threads=self.n_threads,
                n_threads_batch=self.n_threads_batch,
                n_gpu_layers=self.n_gpu_layers,
                flash_attn=self.flash_attn,
                verbose=False,
            )
        else:
            self._llm = Llama.from_pretrained(
                repo_id=self.repo_id,
                filename=self.filename,
                n_ctx=1024,
                n_threads=self.n_threads,
                n_threads_batch=self.n_threads_batch,
                n_gpu_layers=self.n_gpu_layers,
                flash_attn=self.flash_attn,
                verbose=False,
            )
        return self._llm

    @staticmethod
    def _truncate_context(chunks: Sequence[str] | None, max_chars: int = 400) -> str:
        raw = "\n".join((chunks or [])[:3]).strip()
        if len(raw) <= max_chars:
            return raw
        buf: list[str] = []
        cur = 0
        for tok in word_tokenize(raw, engine="newmm", keep_whitespace=True):
            if cur + len(tok) > max_chars:
                break
            buf.append(tok)
            cur += len(tok)
        return "".join(buf).strip() or raw[:max_chars].strip()

    def _is_clean_query(self, text: str) -> bool:
        """Return True if text has no malformed Thai marks and >= 90% known tokens."""
        if not text:
            return True
        if re.search(r"^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]|[\u0E48-\u0E4B]{2,}|\ufffd", text):
            return False
        tokens = word_tokenize(text, engine="newmm", keep_whitespace=False)
        if not tokens:
            return True
        known = 0
        for tok in tokens:
            if (
                not any(ch.isalnum() for ch in tok)
                or tok.isdigit()
                or tok in self._kasemanee._thai_dict
                or self._kasemanee.is_protected_english(tok)
                or tok.lower() in self._index._scores
            ):
                known += 1
        return (known / len(tokens)) >= 0.90

    def _build_prompt(
        self,
        query: str,
        mode: Tier2Mode,
        context_chunks: Sequence[str] | None = None,
    ) -> str:
        if mode == "FIX":
            return f"<task>[FIX]</task>\n{query}\n"
        if mode == "REWRITE":
            return f"<task>[REWRITE]</task>\n{query}\n"
        if mode == "NEXT_Q":
            joined_ctx = self._truncate_context(context_chunks, max_chars=400)
            return f"<task>[NEXT_Q]</task>\n{query}\nContext:\n{joined_ctx}\n"
        raise ValueError(f"Unsupported Tier 2 mode: {mode!r}. Expected 'FIX', 'REWRITE', or 'NEXT_Q'.")

    def process(
        self,
        query: str,
        mode: Tier2Mode = "FIX",
        context_chunks: Sequence[str] | None = None,
        max_tokens: int = 96,
        force_tier2: bool = False,
    ) -> dict[str, Any]:
        """Tier 2 Deep-Path with Cascaded Short-circuit and LRU Cache."""
        t0 = time.perf_counter()

        if mode == "FIX" and not force_tier2:
            t1 = self.suggest(query, top_k=1)
            high_conf_layout = t1["detected_issue"] in (
                "keyboard_layout_en_to_th",
                "keyboard_layout_th_to_en",
            )
            clean_enough = (
                t1["detected_issue"] in (None, "keyboard_layout_en_to_th", "keyboard_layout_th_to_en")
                and self._is_clean_query(t1["normalized_query"])
            )
            if high_conf_layout or not t1["needs_tier2"] or clean_enough:
                output_text = t1["normalized_query"]
                return {
                    "query": query,
                    "mode": mode,
                    "output": output_text,
                    "changed": output_text != query,
                    "tier": "tier1_sync",
                    "short_circuited": True,
                    "cache_hit": t1["cache_hit"],
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 3),
                }

        norm_input = unicodedata.normalize("NFC", query).strip()
        ctx_hash = (
            hashlib.sha256("\n".join((context_chunks or [])[:3]).encode("utf-8")).hexdigest()
            if mode == "NEXT_Q"
            else ""
        )
        t2_key = (mode, norm_input, ctx_hash)
        if self.cache_size > 0 and t2_key in self._tier2_cache:
            self._tier2_cache.move_to_end(t2_key)
            cached = dict(self._tier2_cache[t2_key])
            cached["query"] = query
            cached["cache_hit"] = True
            cached["latency_ms"] = round((time.perf_counter() - t0) * 1000.0, 3)
            return cached

        llm = self._ensure_llm()
        norm_query, _ = self._kasemanee.normalize_query(norm_input)
        prompt = self._build_prompt(norm_query, mode=mode, context_chunks=context_chunks)
        stop_tokens = (
            ["<|im_end|>", "<|endoftext|>", "<task>"]
            if mode == "NEXT_Q"
            else ["<|im_end|>", "<|endoftext|>", "\n"]
        )
        effective_max_tokens = (
            min(max_tokens, 96)
            if mode == "NEXT_Q"
            else min(max(int(len(norm_query) * 1.2), 32), 64)
        )
        llm_kwargs: dict[str, Any] = {
            "max_tokens": effective_max_tokens,
            "temperature": 0.1,
            "stop": stop_tokens,
        }
        if mode == "NEXT_Q":
            llm_kwargs["repeat_penalty"] = 1.15
        output = llm(prompt, **llm_kwargs)
        text = output["choices"][0]["text"].strip()
        usage = output.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens", 0))
        completion_tokens = int(usage.get("completion_tokens", 0))
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 3)

        if mode == "NEXT_Q":
            q_words = (
                "อะไร", "อย่างไร", "ยังไง", "เท่าไร", "เท่าไหร่", "กี่",
                "เมื่อไร", "เมื่อไหร่", "ที่ไหน", "ใคร", "ทำไม", "หรือไม่",
                "บ้าง", "ไหม", "ใด", "ไหน",
            )
            q_endings = q_words + ("?", "คะ", "ครับ")
            norm_orig = norm_input.lower()
            questions: list[str] = []
            for raw_line in text.splitlines():
                cleaned = re.sub(
                    r"^(?:คำถาม(?:ที่\s*\d+)?\s*[:：]\s*|[-•]\s*|\(?\d+[.)]\s*)",
                    "",
                    raw_line.strip(),
                ).strip()
                if not cleaned or re.search(r"[\u4e00-\u9fff]", cleaned):
                    continue
                if not (cleaned.endswith("?") or any(w in cleaned for w in q_words)):
                    continue
                if not any(cleaned.endswith(end) for end in q_endings):
                    continue
                c_low = cleaned.lower()
                if c_low == norm_orig or SequenceMatcher(None, c_low, norm_orig).ratio() >= 0.80:
                    continue
                if any(
                    c_low == prev.lower() or SequenceMatcher(None, c_low, prev.lower()).ratio() >= 0.80
                    for prev in questions
                ):
                    continue
                questions.append(cleaned)
                if len(questions) >= 3:
                    break
            result: dict[str, Any] = {
                "query": query,
                "mode": mode,
                "follow_up_questions": questions,
                "tier": "tier2_deep",
                "cache_hit": False,
                "latency_ms": latency_ms,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
            }
        else:
            out_text = text or norm_query
            result = {
                "query": query,
                "mode": mode,
                "output": out_text,
                "changed": out_text != query,
                "tier": "tier2_deep",
                "short_circuited": False,
                "cache_hit": False,
                "latency_ms": latency_ms,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
            }

        if self.cache_size > 0:
            self._tier2_cache[t2_key] = dict(result)
            if len(self._tier2_cache) > self.cache_size:
                self._tier2_cache.popitem(last=False)

        return result

    async def aprocess(
        self,
        query: str,
        mode: Tier2Mode = "FIX",
        context_chunks: Sequence[str] | None = None,
        max_tokens: int = 96,
        force_tier2: bool = False,
    ) -> dict[str, Any]:
        """Tier 2 Asynchronous Deep-Path (offloads llama.cpp inference to worker thread)."""
        return await asyncio.to_thread(
            self.process,
            query,
            mode=mode,
            context_chunks=context_chunks,
            max_tokens=max_tokens,
            force_tier2=force_tier2,
        )
