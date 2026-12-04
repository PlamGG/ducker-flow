"""Baseline 1: Heuristic Regex + Dictionary SKU Parser."""

import re
import time

from duckersku.normalizer import normalize_text, normalize_units

LEXICONS: dict[str, list[str]] = {
    "Brand": ["Nike", "Adidas", "Uniqlo", "Zara", "Samsung", "Apple", "Xiaomi", "Sony", "มาม่า", "โออิชิ", "ตราช้าง"],
    "Color": ["ดำ", "ขาว", "แดง", "น้ำเงิน", "ฟ้า", "เขียว", "เหลือง", "ชมพู", "ม่วง", "เทา", "พาสเทล", "Black", "White", "Navy"],
    "Size": ["Free Size", "Oversize", "2XL", "3XL", "XS", "XL", "S", "M", "L", "A4"],
    "Material": ["คอตตอน 100%", "Cotton 100%", "คอตตอน", "Cotton", "โพลีเอสเตอร์", "ลินิน", "หนังแท้", "สแตนเลส 304", "สแตนเลส", "พลาสติก PP"],
    "Gender": ["ผู้หญิง", "ผู้ชาย", "เด็ก", "Unisex", "ทารก"],
}

DIMENSION_RE = re.compile(r"\b(\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?)?)\b")
QTY_UNIT_RE = re.compile(
    r"(?<!กันแสง\s)(?<!ลด\s)(?<!ประกัน\s)(?<!ใน\s)(\d+(?:\.\d+)?)\s*"
    r"(กก\.|กิโลกรัม|กิโล|กรัม|ก\.|g|มล\.|มล|ml|cc|ลิตร|L|นิ้ว|มม\.|มม|ซม\.|ซม|ม\.|cm|mm|ตัว|ชิ้น|แพ็ค|ขวด|ซอง|กล่อง|คู่|หัว|ผืน|โคม|ชุด|ใบ|แผ่น|หลอด|เส้น|แท่ง|pcs|pack)\b",
    re.IGNORECASE,
)


class RegexBaselineParser:
    """Baseline 1 heuristic parser using regex and fixed lexicons."""

    def parse(self, raw_text: str) -> dict:
        t0 = time.perf_counter()
        norm = normalize_text(raw_text)
        spans: list[dict] = []

        for entity, words in LEXICONS.items():
            for w in words:
                if entity == "Color" and not w.isascii():
                    pat = rf"{re.escape(w)}(?:อ่อน|เข้ม|พาสเทล|ด้าน|เงา)?"
                else:
                    pat = rf"\b{re.escape(w)}\b" if w.isascii() else re.escape(w)
                for m in re.finditer(pat, norm, re.IGNORECASE):
                    spans.append({
                        "entity": entity,
                        "text": norm[m.start():m.end()],
                        "start": m.start(),
                        "end": m.end(),
                        "score": 1.0,
                    })

        dim_ranges: list[tuple[int, int]] = []
        for m in DIMENSION_RE.finditer(norm):
            dim_ranges.append((m.start(1), m.end(1)))
            spans.append({
                "entity": "Size",
                "text": m.group(1),
                "start": m.start(1),
                "end": m.end(1),
                "score": 1.0,
            })

        for m in QTY_UNIT_RE.finditer(norm):
            q_s, q_e = m.start(1), m.end(1)
            if not any(not (q_e <= ds or q_s >= de) for ds, de in dim_ranges):
                spans.append({
                    "entity": "Quantity",
                    "text": m.group(1),
                    "start": q_s,
                    "end": q_e,
                    "score": 1.0,
                })
            spans.append({
                "entity": "Unit",
                "text": m.group(2),
                "start": m.start(2),
                "end": m.end(2),
                "score": 1.0,
            })

        spans.sort(key=lambda s: s["start"])
        norm_units = normalize_units(norm, spans)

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
            "normalized_text": norm,
            "attributes": attrs,
            "normalized_units": norm_units,
            "spans": spans,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }
