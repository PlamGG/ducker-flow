"""
Stage 0: Text Sanitation & Single char_map Offset Engine
- Normalizes Thai numerals (๑๒๓ -> 123)
- Normalizes "ทับ" or " / " to "/"
- Collapses spaced postcodes ("2 0 2 3 0" -> "20230") and redundant whitespaces
- Tracks exact character index mapping (clean_index -> raw_index) in char_map
- Provides map_offset(clean_start, clean_end) -> (raw_start, raw_end)
"""
import re
from typing import List, Tuple

THAI_TO_ARABIC_DIGITS = {
    '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4',
    '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9'
}


class Stage0Sanitizer:
    def __init__(self):
        # Spaced postcode regex (e.g. "1 0 1 1 0" or "๑ ๐ ๑ ๑ ๐")
        self.spaced_postcode_pattern = re.compile(
            r'(?<![0-9๐-๙])([0-9๐-๙])\s+([0-9๐-๙])\s+([0-9๐-๙])\s+([0-9๐-๙])\s+([0-9๐-๙])(?![0-9๐-๙])'
        )

    def sanitize(self, raw_text: str) -> Tuple[str, List[int], List[int]]:
        """
        Sanitize text while building cumulative char_map.
        clean_to_raw_start[clean_idx] = start position in raw_text for this clean character
        clean_to_raw_end[clean_idx]   = end position in raw_text for this clean character
        """
        if not raw_text:
            return "", [0], [0]

        clean_chars = []
        raw_starts = []
        raw_ends = []

        i = 0
        n = len(raw_text)

        while i < n:
            # Check for spaced 5-digit postcode starting at i
            m_postcode = self.spaced_postcode_pattern.match(raw_text[i:])
            if m_postcode:
                raw_match_len = len(m_postcode.group(0))
                digits = [m_postcode.group(1), m_postcode.group(2), m_postcode.group(3), m_postcode.group(4), m_postcode.group(5)]
                
                start_offset = 0
                for d in digits:
                    pos_in_match = m_postcode.group(0).find(d, start_offset)
                    actual_raw_idx = i + pos_in_match
                    arabic_digit = THAI_TO_ARABIC_DIGITS.get(d, d)
                    clean_chars.append(arabic_digit)
                    raw_starts.append(actual_raw_idx)
                    raw_ends.append(actual_raw_idx + 1)
                    start_offset = pos_in_match + 1

                i += raw_match_len
                continue

            # Check for "ทับ"
            if raw_text[i:i+3] == "ทับ":
                clean_chars.append("/")
                raw_starts.append(i)
                raw_ends.append(i + 3)
                i += 3
                continue

            # Check for " / " or " /" or "/ " -> normalized to "/"
            if raw_text[i] == '/':
                # check if preceded or followed by space
                clean_chars.append('/')
                raw_starts.append(i)
                raw_ends.append(i + 1)
                i += 1
                continue

            # Check for Thai digits
            ch = raw_text[i]
            if ch in THAI_TO_ARABIC_DIGITS:
                clean_chars.append(THAI_TO_ARABIC_DIGITS[ch])
                raw_starts.append(i)
                raw_ends.append(i + 1)
                i += 1
                continue

            # Check for whitespace collapsing (consecutive whitespaces)
            if ch in [' ', '\t', '\r']:
                # count full sequence of spaces
                w_start = i
                while i < n and raw_text[i] in [' ', '\t', '\r']:
                    i += 1
                clean_chars.append(' ')
                raw_starts.append(w_start)
                raw_ends.append(i)
                continue

            # Normal character
            clean_chars.append(ch)
            raw_starts.append(i)
            raw_ends.append(i + 1)
            i += 1

        # Final sentinel values
        raw_starts.append(n)
        raw_ends.append(n)
        clean_text = "".join(clean_chars)
        return clean_text, raw_starts, raw_ends

    def map_offset(self, raw_starts: List[int], raw_ends: List[int], clean_start: int, clean_end: int, raw_text_len: int) -> Tuple[int, int]:
        """
        Map a span on clean_text [clean_start:clean_end] back to raw_text [raw_start:raw_end].
        """
        if clean_start >= len(raw_starts) - 1:
            raw_start = raw_text_len
        else:
            raw_start = raw_starts[clean_start]

        if clean_end <= 0:
            raw_end = 0
        elif clean_end > len(raw_ends) - 1:
            raw_end = raw_text_len
        else:
            raw_end = raw_ends[clean_end - 1]

        return raw_start, raw_end
