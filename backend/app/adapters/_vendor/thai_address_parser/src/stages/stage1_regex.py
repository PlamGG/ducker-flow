"""
Stage 1: Regex & Anti-Collision Engine
- Extracts Postal Code (5 digits, preferring end of text)
- Extracts Phone Numbers (06x, 08x, 09x for mobile, 02x for fixed-line)
- Extracts Alphanumeric House Numbers (e.g., "45/12 ก.", "123/45", "99")
- Implements strict Anti-Collision Filters against:
  * Tracking numbers (e.g., "TH0812345678", "KEX0987654321")
  * Order / SKU IDs (e.g., "ORDER-12345", "SKU-99/12")
  * Price / Currency amounts (e.g., "ยอด 590 บ.", "ราคา 1,200 บาท", "590฿")
  * General 10-digit/11-digit non-phone numeric identifiers
"""
import re
from typing import Dict, List, Optional, Tuple, Any


class Stage1RegexEngine:
    def __init__(self):
        # 1. Negative Filters (Tracking, Order, SKU, Prices)
        # Tracking patterns: 2-4 uppercase letters followed by digits, or containing hyphens
        self.tracking_pattern = re.compile(
            r'(?i)\b(?:TH|KEX|FLASH|JT|J&T|SPX|EMS|KER)[0-9A-Z]{7,16}\b'
        )
        self.order_sku_pattern = re.compile(
            r'(?i)\b(?:ORDER|ORD|INV|SKU|REF|TRACKING)[-:\s#]+[0-9A-Z/]{3,16}\b'
        )
        # Currency and price pattern:
        # Matches e.g. "ยอด 590 บ.", "ราคา 1,200 บาท", "590 บาท", "99.-"
        self.price_pattern = re.compile(
            r'(?:ยอด|ราคา|โอน|รวม|จ่าย|ค่าส่ง)\s*([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s*(?:บาท|บ\.|฿)|(?<![0-9A-Za-z\-])([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s*(?:บาท|บ\.|฿|\.-)'
        )

        # 2. Phone Pattern:
        # Matches:
        # - Mobile (10 digits): 06, 08, 09 with optional hyphens or spaces (e.g. 0812345678, 095-123-4567, 061 987 6543, 081-234-5678)
        # - Fixed line (9 digits): 02 with optional hyphens or spaces (e.g. 02-345-6789, 023456789)
        # Mobile pattern matches:
        # e.g. 0812345678, 095-123-4567, 061 987 6543, 081-234-5678
        self.phone_pattern = re.compile(
            r'(?<![0-9A-Za-z])(0[689][0-9][-\s]?[0-9]{3,4}[-\s]?[0-9]{3,4}|02[-\s]?[0-9]{3}[-\s]?[0-9]{4})(?![0-9A-Za-z])'
        )

        # 3. Postcode Pattern:
        # 5 consecutive digits, typically near the end or preceded by admin clues
        self.postcode_pattern = re.compile(
            r'(?<![0-9])([1-9][0-9]{4})(?![0-9])'
        )

        # 4. House Number Pattern:
        # Preceded optionally by 'เลขที่', 'บ้านเลขที่', or standalone alphanumeric like "45/12 ก.", "101/2"
        # Match dot explicitly if present after Thai/English letter
        self.house_no_prefix_pattern = re.compile(
            r'(?:บ้านเลขที่|เลขที่)\s*([0-9]+(?:/[0-9]+)?(?:\s*[ก-ฮa-zA-Z](?:\.[0-9]*)?\.?)?)'
        )
        self.house_no_standalone_pattern = re.compile(
            r'(?<![0-9A-Za-z])([0-9]{1,4}/[0-9]{1,3}(?:\s*[ก-ฮA-Za-z](?:\.[0-9]*)?\.?)?)(?![0-9A-Za-z])'
        )

    def extract(self, clean_text: str) -> Dict[str, Any]:
        """
        Extract Postal Code, Phone Numbers, and House Number from clean_text.
        Returns:
            {
                "phones": [{"text": str, "span": (start, end)}],
                "postcode": {"text": str, "span": (start, end)} or None,
                "house_no": {"text": str, "span": (start, end)} or None,
                "negatives_blocked": [{"type": str, "text": str, "span": (start, end)}]
            }
        """
        # Step 1: Identify and mask out Negatives (Tracking, Order IDs, Prices)
        negatives_blocked = []
        blocked_spans = []

        for m in self.tracking_pattern.finditer(clean_text):
            span = (m.start(), m.end())
            negatives_blocked.append({"type": "tracking", "text": m.group(0), "span": span})
            blocked_spans.append(span)

        for m in self.order_sku_pattern.finditer(clean_text):
            span = (m.start(), m.end())
            negatives_blocked.append({"type": "order_sku", "text": m.group(0), "span": span})
            blocked_spans.append(span)

        for m in self.price_pattern.finditer(clean_text):
            span = (m.start(), m.end())
            negatives_blocked.append({"type": "price", "text": m.group(0), "span": span})
            blocked_spans.append(span)

        def is_blocked(start: int, end: int) -> bool:
            for b_start, b_end in blocked_spans:
                if max(start, b_start) < min(end, b_end):
                    return True
            return False

        # Step 2: Extract Phone Numbers
        phones = []
        for m in self.phone_pattern.finditer(clean_text):
            p_start, p_end = m.start(), m.end()
            if is_blocked(p_start, p_end):
                continue
            
            raw_phone = m.group(0)
            clean_digits = re.sub(r'[-\s]', '', raw_phone)
            # Mobile must be 10 digits, 02 must be 9 digits
            if (raw_phone.startswith('02') and len(clean_digits) == 9) or \
               (raw_phone[:2] in ['06', '08', '09'] and len(clean_digits) == 10):
                phones.append({
                    "text": raw_phone,
                    "digits": clean_digits,
                    "span": (p_start, p_end)
                })
                # Add phone span to blocked list so it doesn't collide with house_no
                blocked_spans.append((p_start, p_end))
            else:
                pass

        # Step 3: Extract Postcode (5 digits, prioritizing rightmost matching a valid range)
        postcode = None
        postcode_matches = list(self.postcode_pattern.finditer(clean_text))
        # Iterate backwards from end of text
        for m in reversed(postcode_matches):
            p_start, p_end = m.start(), m.end()
            if is_blocked(p_start, p_end):
                continue
            
            p_val = m.group(1)
            # Postcodes in Thailand are between 10000 and 96999
            if 10000 <= int(p_val) <= 97000:
                postcode = {
                    "text": p_val,
                    "span": (p_start, p_end)
                }
                blocked_spans.append((p_start, p_end))
                break

        # Step 4: Extract House Number
        house_no = None
        # First check explicit prefix "เลขที่" / "บ้านเลขที่"
        m_h_pref = self.house_no_prefix_pattern.search(clean_text)
        if m_h_pref and not is_blocked(m_h_pref.start(1), m_h_pref.end(1)):
            house_no = {
                "text": m_h_pref.group(1).strip(),
                "span": (m_h_pref.start(1), m_h_pref.end(1))
            }
        else:
            # Check standalone pattern (e.g., "45/12 ก.")
            for m in self.house_no_standalone_pattern.finditer(clean_text):
                h_start, h_end = m.start(1), m.end(1)
                if not is_blocked(h_start, h_end):
                    house_no = {
                        "text": m.group(1).strip(),
                        "span": (h_start, h_end)
                    }
                    break

        return {
            "phones": phones,
            "postcode": postcode,
            "house_no": house_no,
            "negatives_blocked": negatives_blocked
        }
