"""Stage 1 Text Pre-normalizer & Stage 3 Span-guided Unit Normalizer."""

import re
import unicodedata

UNIT_MAP: dict[str, str] = {
    "กก.": "kg",
    "กิโล": "kg",
    "กิโลกรัม": "kg",
    "kg": "kg",
    "กรัม": "g",
    "ก.": "g",
    "g": "g",
    "มล.": "ml",
    "มล": "ml",
    "ml": "ml",
    "cc": "ml",
    "ลิตร": "l",
    "l": "l",
    "นิ้ว": "inch",
    "inch": "inch",
    "มม.": "mm",
    "มม": "mm",
    "mm": "mm",
    "ซม.": "cm",
    "ซม": "cm",
    "cm": "cm",
    "ม.": "m",
    "ตัว": "pcs",
    "ชิ้น": "pcs",
    "ขวด": "pcs",
    "ซอง": "pcs",
    "กล่อง": "pcs",
    "คู่": "pcs",
    "หัว": "pcs",
    "ผืน": "pcs",
    "โคม": "pcs",
    "ชุด": "pcs",
    "ใบ": "pcs",
    "แผ่น": "pcs",
    "หลอด": "pcs",
    "เส้น": "pcs",
    "แท่ง": "pcs",
    "pcs": "pcs",
    "แพ็ค": "pack",
    "pack": "pack",
}

MULTIPLIER_RE = re.compile(r"(?:x|×|\*|แพ็ค)\s*(\d+)", re.IGNORECASE)
BOGO_RE = re.compile(r"(\d+)\s*แถม\s*(\d+)")


def normalize_text(raw_text: str) -> str:
    """Stage 1: Unicode NFC normalization and whitespace cleanup."""
    nfc = unicodedata.normalize("NFC", raw_text)
    return " ".join(nfc.split())


def canonicalize_unit(raw_unit: str) -> str:
    key = raw_unit.strip().lower()
    return UNIT_MAP.get(key, key)


def normalize_units(normalized_text: str, spans: list[dict]) -> list[dict]:
    """Stage 3: Pair Quantity + Unit spans and compute multiplier & total_value."""
    qty_spans = [s for s in spans if s["entity"] == "Quantity"]
    unit_spans = [s for s in spans if s["entity"] == "Unit"]

    results: list[dict] = []
    used_qty_idx: set[int] = set()

    # Check for "N แถม M" pattern first when no explicit unit or with pcs
    for m in BOGO_RE.finditer(normalized_text):
        n_buy = int(m.group(1))
        n_free = int(m.group(2))
        results.append({
            "value": 1.0,
            "raw_unit": "pcs",
            "canonical_unit": "pcs",
            "multiplier": n_buy + n_free,
            "total_value": float(n_buy + n_free),
            "expression": m.group(0),
        })
        for idx, qs in enumerate(qty_spans):
            if qs["start"] >= m.start() and qs["end"] <= m.end():
                used_qty_idx.add(idx)

    for us in unit_spans:
        best_idx = None
        best_dist = 15
        for idx, qs in enumerate(qty_spans):
            if idx in used_qty_idx:
                continue
            dist = us["start"] - qs["end"]
            if 0 <= dist <= best_dist:
                best_dist = dist
                best_idx = idx

        if best_idx is None:
            continue

        qs = qty_spans[best_idx]
        used_qty_idx.add(best_idx)
        try:
            val = float(qs["text"].replace(",", ""))
        except ValueError:
            continue

        canon = canonicalize_unit(us["text"])
        multiplier = 1
        expr_start = qs["start"]
        expr_end = us["end"]

        # Look ahead for "x 6" / "× 6"
        after_text = normalized_text[us["end"] : us["end"] + 12]
        m_after = re.match(r"\s*(?:x|×|\*)\s*(\d+)", after_text, re.IGNORECASE)
        if m_after:
            multiplier = int(m_after.group(1))
            expr_end = us["end"] + m_after.end()
        else:
            # Look behind for "แพ็ค "
            before_text = normalized_text[max(0, qs["start"] - 10) : qs["start"]]
            m_before = re.search(r"(แพ็ค)\s*$", before_text)
            if m_before:
                expr_start = qs["start"] - len(m_before.group(0))
                if canon == "pcs":
                    multiplier = int(val)
                    val = 1.0

        results.append({
            "value": val,
            "raw_unit": us["text"],
            "canonical_unit": canon,
            "multiplier": multiplier,
            "total_value": round(val * multiplier, 4),
            "expression": normalized_text[expr_start:expr_end].strip(),
        })

    return results
