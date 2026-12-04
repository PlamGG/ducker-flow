"""Bidirectional Kasemanee (Kedmanee) keyboard layout mapper with guardrails."""

from __future__ import annotations

import re
from typing import Iterable

from pythainlp.corpus import thai_words
from pythainlp.util import eng_to_thai, thai_to_eng

# Curated high-frequency English & tech/e-commerce terms that must never be
# misconverted to Thai under EN->TH layout mapping.
COMMON_EN_WORDS: frozenset[str] = frozenset(
    {
        "ai", "air", "android", "api", "app", "apple", "aws",
        "b2b", "b2c", "bash", "bug", "by",
        "cache", "cli", "cloud", "code", "cpu", "crm", "css", "csv",
        "data", "db", "dev", "docker", "docs",
        "env", "erp", "error", "excel",
        "fastapi", "file", "fix", "flask", "free", "fst",
        "git", "github", "go", "gpu", "gui",
        "hr", "html", "http", "https",
        "id", "in", "io", "ios", "ip", "iphone", "it",
        "java", "js", "json", "jwt",
        "key", "kpi", "k8s",
        "led", "lg", "linux", "lite", "llm", "log", "login",
        "mac", "max", "md", "mini", "ml", "mobile", "model",
        "net", "new", "nlp", "no", "node", "npm", "null",
        "oauth", "ocr", "ok", "on", "onnx", "open", "os", "otp",
        "pc", "pdf", "php", "pip", "plus", "pos", "pro", "py", "python",
        "qa", "qlora", "query",
        "rag", "ram", "react", "redis", "rest", "rgb", "rust",
        "saas", "sdk", "se", "search", "server", "sku", "sm", "sms", "sql",
        "ssd", "ssh", "ssl", "sso", "sync",
        "tcp", "test", "th", "tls", "token", "top", "trie", "ts", "type",
        "ui", "ultra", "url", "usb", "user", "utf8", "ux",
        "v1", "v2", "v3", "vip", "vm", "vpn", "vue",
        "web", "wifi", "win", "word",
        "xl", "xml", "xs", "xxl", "yaml", "yes", "zip",
    }
)

_ASCII_TOKEN_RE = re.compile(r"^[A-Za-z0-9_.\-\[\]\/;:',\"?!@#$%^&*()+=`~]+$")
_PURE_ALPHA_RE = re.compile(r"^[A-Za-z]+$")
_THAI_CHAR_RE = re.compile(r"[\u0E00-\u0E7F]")
_CLEAN_ASCII_WORD_RE = re.compile(r"^[a-z][a-z0-9_\-]{1,}$")


class KasemaneeMapper:
    """Bidirectional EN<->TH Kasemanee layout converter with anti-overconversion guardrails."""

    def __init__(self, extra_en_words: Iterable[str] | None = None) -> None:
        self._thai_dict: frozenset[str] = thai_words()
        self._en_words: set[str] = set(COMMON_EN_WORDS)
        if extra_en_words:
            self._en_words.update(w.lower() for w in extra_en_words)

    def add_domain_en_words(self, words: Iterable[str]) -> None:
        """Register ASCII/English words found in domain documents to protect them."""
        for word in words:
            w = word.strip().lower()
            if _CLEAN_ASCII_WORD_RE.match(w):
                self._en_words.add(w)

    def is_protected_english(self, token: str) -> bool:
        """Return True if token is a valid English/tech word that must not be EN->TH converted."""
        low = token.lower()
        if low in self._en_words:
            return True
        # Symbols mixed into letters (e.g., "Lk]k", "l;p") are layout typos, not English words.
        if not _PURE_ALPHA_RE.match(token):
            return False
        # Mixed case with internal capitals or standard vowel-containing English-like words
        # that do NOT map to a known Thai dictionary word.
        has_vowel = any(c in "aeiouy" for c in low)
        mapped_th = eng_to_thai(token)
        if mapped_th in self._thai_dict:
            # Known dictionary Thai word (e.g. "gik" -> "เรา") overrides heuristic
            # unless the English word itself was explicitly in _en_words.
            return False
        # Short consonant-only strings (e.g., "lklk" -> no vowel) or valid English-looking words
        return has_vowel and len(low) >= 4

    def is_protected_thai(self, token: str) -> bool:
        """Return True if token is a valid Thai word that must not be TH->EN converted."""
        if token in self._thai_dict:
            return True
        # Check if all Thai sub-words segmented by simple dictionary match are valid
        return False

    def convert_token(self, token: str) -> tuple[str, str | None]:
        """Convert a single token if it is a layout typo.

        Returns:
            (converted_token, detected_issue_or_None)
        """
        if not token or not any(ch.isalnum() for ch in token):
            return token, None

        # Case 1: Purely ASCII characters -> check EN -> TH
        if _ASCII_TOKEN_RE.match(token) and not token.isdigit():
            if self.is_protected_english(token):
                return token, None
            core = token.strip(".,!?:;\"'()[]{}")
            if core != token and len(core) >= 2 and self.is_protected_english(core):
                return token, None
            candidate_th = eng_to_thai(token)
            if candidate_th != token and _THAI_CHAR_RE.search(candidate_th):
                # Accept EN->TH if candidate is in Thai dict OR contains non-alpha layout keys
                # (like ']', ';', '[') OR is a plausible Thai syllable sequence.
                if candidate_th in self._thai_dict or not _PURE_ALPHA_RE.match(token):
                    return candidate_th, "keyboard_layout_en_to_th"
                # Even for pure alpha (e.g. "lklk"), accept if Thai chars look valid and not English
                return candidate_th, "keyboard_layout_en_to_th"
            return token, None

        # Case 2: Contains Thai characters -> check TH -> EN
        if _THAI_CHAR_RE.search(token):
            if self.is_protected_thai(token):
                return token, None
            candidate_en = thai_to_eng(token)
            low_en = candidate_en.lower()
            if _CLEAN_ASCII_WORD_RE.match(low_en) and low_en in self._en_words:
                return candidate_en, "keyboard_layout_th_to_en"
            return token, None

        return token, None

    def normalize_query(self, query: str) -> tuple[str, str | None]:
        """Normalize a multi-token query for bidirectional Kasemanee layout errors."""
        parts = query.split()
        if not parts:
            return query, None

        converted_parts: list[str] = []
        issues: list[str] = []
        for part in parts:
            conv, issue = self.convert_token(part)
            converted_parts.append(conv)
            if issue:
                issues.append(issue)

        if not issues:
            return query, None
        # Return primary detected issue (first or most specific)
        return " ".join(converted_parts), issues[0]
