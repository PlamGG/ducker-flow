"""Domain-adaptive Pre-computed Top-K Trie, Suffix Index, and Fuzzy Matcher."""

from __future__ import annotations

import math
import re
import unicodedata
from collections import defaultdict
from typing import Any, Sequence

from pythainlp.tokenize import word_tokenize
from rapidfuzz import process
from rapidfuzz.distance import Levenshtein

_ASCII_WORD_RE = re.compile(r"^[A-Za-z0-9_.\-]+$")
_PUNCT_ONLY_RE = re.compile(r"^[\W_]+$", re.UNICODE)


class _TrieNode:
    __slots__ = ("children", "top_k")

    def __init__(self) -> None:
        self.children: dict[str, _TrieNode] = {}
        self.top_k: list[tuple[int, float]] = []


def _join_tokens(tokens: Sequence[str]) -> str:
    """Join Thai and ASCII tokens cleanly (space around ASCII boundaries, none between Thai)."""
    if not tokens:
        return ""
    out: list[str] = [tokens[0]]
    for prev, curr in zip(tokens, tokens[1:]):
        prev_ascii = bool(_ASCII_WORD_RE.match(prev))
        curr_ascii = bool(_ASCII_WORD_RE.match(curr))
        if prev_ascii or curr_ascii:
            out.append(" " + curr)
        else:
            out.append(curr)
    return "".join(out)


class DomainIndex:
    """In-memory domain index supporting O(L) Top-K prefix, suffix, and guarded fuzzy search."""

    FORMAT_VERSION = "1.0"

    def __init__(self, max_terms: int = 50_000, top_k_cache: int = 10) -> None:
        self.max_terms = max_terms
        self.top_k_cache = top_k_cache
        self._root = _TrieNode()
        self._terms: list[str] = []
        self._scores: list[float] = []
        self._term_to_id: dict[str, int] = {}
        self._suffix_index: dict[str, list[tuple[int, float]]] = {}
        self._fuzzy_terms: list[str] = []
        self._fuzzy_ids: list[int] = []
        self._en_vocab: set[str] = set()
        self._fitted: bool = False
        self.version: int = 0

    @property
    def is_fitted(self) -> bool:
        return self._fitted

    @property
    def num_terms(self) -> int:
        return len(self._terms)

    @property
    def en_vocab(self) -> set[str]:
        return self._en_vocab

    def fit(self, documents: Sequence[str], weights: Sequence[float] | None = None) -> None:
        """Build Pre-computed Top-K Trie and Suffix Index from raw domain documents."""
        if weights is not None and len(weights) != len(documents):
            raise ValueError(
                f"weights length ({len(weights)}) must match documents length ({len(documents)})."
            )

        term_weights: dict[str, float] = defaultdict(float)
        doc_freq: dict[str, int] = defaultdict(int)
        term_subtokens: dict[str, list[str]] = {}
        en_vocab: set[str] = set()

        for idx, raw_doc in enumerate(documents):
            if not raw_doc:
                continue
            doc = unicodedata.normalize("NFC", raw_doc).strip()
            if not doc:
                continue
            w = float(weights[idx]) if weights is not None else 1.0
            if w <= 0:
                w = 1.0

            seen_in_doc: set[str] = set()
            tokens = [
                t
                for t in word_tokenize(doc, engine="newmm", keep_whitespace=False)
                if t and not _PUNCT_ONLY_RE.match(t)
            ]
            for tok in tokens:
                if _ASCII_WORD_RE.match(tok) and len(tok) >= 2 and not tok.isdigit():
                    en_vocab.add(tok.lower())

            # Preserve short documents (e.g., product titles / headings) as primary candidates
            if len(doc) <= 80:
                term_weights[doc] += w * 1.5
                seen_in_doc.add(doc)
                term_subtokens[doc] = tokens

            # Extract 1..4-gram phrases with weight propagation
            n_tok = len(tokens)
            for start in range(n_tok):
                for span in range(1, min(5, n_tok - start + 1)):
                    sub = tokens[start : start + span]
                    phrase = _join_tokens(sub)
                    if len(phrase) < 2:
                        continue
                    # Slight length boost for multi-word phrases over isolated fragments
                    phrase_boost = 1.0 + 0.15 * (span - 1)
                    term_weights[phrase] += w * phrase_boost
                    seen_in_doc.add(phrase)
                    if phrase not in term_subtokens:
                        term_subtokens[phrase] = sub

            for t in seen_in_doc:
                doc_freq[t] += 1

        if not term_weights:
            self._reset_empty()
            return

        # Combine propagated weight with gentle log-IDF dampening and prune to max_terms
        n_docs = max(len(documents), 1)
        scored_terms: list[tuple[str, float]] = []
        for term, raw_w in term_weights.items():
            df = doc_freq[term]
            # Keep high-frequency domain terms strong while dampening ubiquitous 1-token noise
            idf_factor = 1.0 + 0.25 * math.log1p(n_docs / (1.0 + df))
            scored_terms.append((term, raw_w * idf_factor))

        scored_terms.sort(key=lambda x: x[1], reverse=True)
        if len(scored_terms) > self.max_terms:
            scored_terms = scored_terms[: self.max_terms]

        max_score = scored_terms[0][1] if scored_terms else 1.0
        self._terms = [t for t, _ in scored_terms]
        self._scores = [round(s / max_score, 4) for _, s in scored_terms]
        self._term_to_id = {t: i for i, t in enumerate(self._terms)}
        self._en_vocab = en_vocab
        self._build_trie_and_fuzzy()

        # Build Suffix / Sub-token inverted index
        suffix_map: dict[str, list[tuple[int, float]]] = defaultdict(list)
        for tid, term in enumerate(self._terms):
            score = self._scores[tid]
            subs = term_subtokens.get(term, [])
            for tok in subs:
                low_tok = tok.lower()
                if len(low_tok) >= 2 and len(suffix_map[low_tok]) < self.top_k_cache:
                    suffix_map[low_tok].append((tid, score))
        self._suffix_index = dict(suffix_map)
        self._fitted = True
        self.version += 1

    def _build_trie_and_fuzzy(self) -> None:
        """Build Pre-computed Top-K Trie and guarded fuzzy vocabulary from sorted _terms/_scores."""
        self._root = _TrieNode()
        self._fuzzy_terms = []
        self._fuzzy_ids = []
        for tid, term in enumerate(self._terms):
            score = self._scores[tid]
            node = self._root
            for ch in term.lower():
                child = node.children.get(ch)
                if child is None:
                    child = _TrieNode()
                    node.children[ch] = child
                node = child
                if len(node.top_k) < self.top_k_cache:
                    node.top_k.append((tid, score))
            if len(term) >= 4:
                self._fuzzy_terms.append(term.lower())
                self._fuzzy_ids.append(tid)

    def _reset_empty(self) -> None:
        self._root = _TrieNode()
        self._terms = []
        self._scores = []
        self._term_to_id = {}
        self._suffix_index = {}
        self._fuzzy_terms = []
        self._fuzzy_ids = []
        self._en_vocab = set()
        self._fitted = True
        self.version += 1

    def to_dict(self) -> dict[str, Any]:
        """Serialize index state to a JSON-safe dictionary."""
        if not self._fitted:
            raise RuntimeError("Cannot serialize DomainIndex before fit().")
        return {
            "format_version": self.FORMAT_VERSION,
            "term_count": len(self._terms),
            "config": {
                "max_terms": self.max_terms,
                "top_k_cache": self.top_k_cache,
            },
            "terms": self._terms,
            "scores": self._scores,
            "suffix_index": {
                tok: [[tid, sc] for tid, sc in hits]
                for tok, hits in self._suffix_index.items()
            },
            "en_vocab": sorted(self._en_vocab),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "DomainIndex":
        """Restore a DomainIndex from a dictionary produced by to_dict()."""
        if not isinstance(data, dict):
            raise ValueError("Invalid index payload: expected a JSON object.")
        version = data.get("format_version")
        if version != cls.FORMAT_VERSION:
            raise ValueError(
                f"Unsupported index format_version: {version!r} (expected {cls.FORMAT_VERSION!r})."
            )
        required = ("config", "terms", "scores", "suffix_index", "en_vocab")
        missing = [k for k in required if k not in data]
        if missing:
            raise ValueError(f"Invalid index payload: missing required keys {missing}.")

        cfg = data["config"]
        terms = data["terms"]
        scores = data["scores"]
        if not isinstance(terms, list) or not isinstance(scores, list) or len(terms) != len(scores):
            raise ValueError("Invalid index payload: `terms` and `scores` must be equal-length lists.")

        idx = cls(
            max_terms=int(cfg.get("max_terms", 50_000)),
            top_k_cache=int(cfg.get("top_k_cache", 10)),
        )
        idx._terms = [str(t) for t in terms]
        idx._scores = [float(s) for s in scores]
        idx._term_to_id = {t: i for i, t in enumerate(idx._terms)}
        idx._en_vocab = {str(w) for w in data["en_vocab"]}
        idx._suffix_index = {
            str(tok): [(int(tid), float(sc)) for tid, sc in hits]
            for tok, hits in data["suffix_index"].items()
        }
        idx._build_trie_and_fuzzy()
        idx._fitted = True
        idx.version = 1
        return idx

    def prefix_search(self, prefix: str, top_k: int = 5) -> list[dict]:
        """O(L) lookup on Pre-computed Top-K Trie."""
        if not prefix:
            return []
        node = self._root
        for ch in prefix.lower():
            node = node.children.get(ch)
            if node is None:
                return []
        return [
            {"text": self._terms[tid], "score": score, "source": "trie_prefix"}
            for tid, score in node.top_k[:top_k]
        ]

    def suffix_search(self, query: str, top_k: int = 5) -> list[dict]:
        """Google-style suffix and no-space compound matching."""
        if not query or not self._suffix_index:
            return []
        tokens = [
            t.lower()
            for t in word_tokenize(query, engine="newmm", keep_whitespace=False)
            if len(t) >= 2 and not _PUNCT_ONLY_RE.match(t)
        ]
        if not tokens:
            return []

        candidate_scores: dict[int, float] = {}
        for tok in tokens:
            hits = self._suffix_index.get(tok)
            if not hits:
                continue
            for tid, base_score in hits:
                # Boost terms matching multiple query sub-tokens
                candidate_scores[tid] = candidate_scores.get(tid, 0.0) + base_score * 0.85

        if not candidate_scores:
            return []

        ranked = sorted(candidate_scores.items(), key=lambda x: x[1], reverse=True)[:top_k]
        return [
            {
                "text": self._terms[tid],
                "score": round(min(sc, 0.99), 4),
                "source": "suffix_match",
            }
            for tid, sc in ranked
        ]

    def fuzzy_search(self, query: str, top_k: int = 5, max_dist: int = 2) -> list[dict]:
        """Levenshtein fallback strictly guarded by query length >= 4."""
        if len(query) < 4 or not self._fuzzy_terms:
            return []
        matches = process.extract(
            query.lower(),
            self._fuzzy_terms,
            scorer=Levenshtein.distance,
            score_cutoff=max_dist,
            limit=top_k * 2,
        )
        if not matches:
            return []

        results: list[dict] = []
        for _, dist, pos in matches:
            tid = self._fuzzy_ids[pos]
            base_score = self._scores[tid]
            penalty = 1.0 - (0.18 * dist)
            results.append(
                {
                    "text": self._terms[tid],
                    "score": round(max(base_score * penalty, 0.05), 4),
                    "source": "levenshtein_fuzzy",
                }
            )
        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:top_k]
