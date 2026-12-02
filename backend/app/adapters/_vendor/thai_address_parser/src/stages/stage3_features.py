"""
Stage 3 Feature Extraction for CRF Sequence Labeling.
Extracts token-level, morphological, context window (+-2), 
Stage 1 (Regex matches), and Stage 2 (Trie geographic matches) features.
"""
from typing import List, Dict, Any, Tuple
from src.stages.stage0_sanitizer import Stage0Sanitizer
from src.stages.stage1_regex import Stage1RegexEngine
from src.stages.stage2_geothai import Stage2GeoThaiEngine
from src.utils.tokenizer import AddressTokenizer


class FeatureExtractor:
    def __init__(self, stage1: Stage1RegexEngine = None, stage2: Stage2GeoThaiEngine = None):
        self.sanitizer = Stage0Sanitizer()
        self.stage1 = stage1 or Stage1RegexEngine()
        self.stage2 = stage2 or Stage2GeoThaiEngine()
        self.tokenizer = AddressTokenizer()

    def extract_features_and_labels(
        self,
        raw_text: str,
        spans: List[Dict[str, Any]] = None
    ) -> Tuple[List[Dict[str, Any]], List[str], List[Tuple[str, int, int]]]:
        """
        Processes raw text through Stage 0, Stage 1, Stage 2, and tokenizer.
        Produces:
          - features: List[dict] for each token
          - labels: List[str] BIO labels for each token (if spans provided, else empty)
          - token_offsets: List[Tuple[token_text, raw_start, raw_end]]
        """
        # 1. Stage 0: Clean and get offset map
        clean_text, raw_starts, raw_ends = self.sanitizer.sanitize(raw_text)

        # 2. Stage 1: Heuristic Regex extraction on clean_text
        s1_res = self.stage1.extract(clean_text)
        stage1_intervals = []
        if s1_res.get("postcode"):
            s, e = s1_res["postcode"]["span"]
            stage1_intervals.append((s, e, "postal_code"))
        for p in s1_res.get("phones", []):
            s, e = p["span"]
            stage1_intervals.append((s, e, "phone_number"))
        if s1_res.get("house_no"):
            s, e = s1_res["house_no"]["span"]
            stage1_intervals.append((s, e, "house_no"))

        # 3. Stage 2: Geographic Trie extraction on clean_text
        postcode_hint = s1_res["postcode"]["text"] if s1_res.get("postcode") else None
        s2_matches = self.stage2.match_entities(clean_text, postcode_hint=postcode_hint)
        stage2_intervals = []
        for m in s2_matches:
            if m.get("span"):
                s, e = m["span"]
                stage2_intervals.append((s, e, m["entity_type"]))

        # 4. Tokenize clean_text
        tokens_with_clean_spans = self.tokenizer.tokenize(clean_text)

        # Map token spans back to raw_text
        token_data = []
        raw_text_len = len(raw_text)
        for tok_text, c_start, c_end in tokens_with_clean_spans:
            r_start, r_end = self.sanitizer.map_offset(raw_starts, raw_ends, c_start, c_end, raw_text_len)
            token_data.append({
                "text": tok_text,
                "clean_start": c_start,
                "clean_end": c_end,
                "raw_start": r_start,
                "raw_end": r_end
            })

        gt_intervals = [(s["start"], s["end"], s["label"]) for s in spans] if spans else []

        token_features_list = []
        token_labels_list = []

        for i, tok in enumerate(token_data):
            c_start = tok["clean_start"]
            c_end = tok["clean_end"]
            r_start = tok["raw_start"]
            r_end = tok["raw_end"]
            tok_text = tok["text"]

            # Stage 1 regex label
            s1_label = "O"
            for start, end, lbl in stage1_intervals:
                if not (c_end <= start or c_start >= end):
                    s1_label = lbl
                    break

            # Stage 2 trie label
            s2_label = "O"
            for start, end, lbl in stage2_intervals:
                if not (c_end <= start or c_start >= end):
                    s2_label = lbl
                    break

            # Token basic attributes
            feat = {
                "bias": 1.0,
                "word": tok_text,
                "is_digit": tok_text.isdigit(),
                "is_thai_digit": bool(tok_text and "๐" <= tok_text[0] <= "๙"),
                "is_alpha": tok_text.isalpha(),
                "is_space": tok_text.isspace(),
                "len": len(tok_text),
                "s1_regex": s1_label,
                "s2_trie": s2_label,
            }
            token_features_list.append(feat)

            # Ground truth BIO label
            if spans is not None:
                matched_label = "O"
                is_begin = False
                for start, end, lbl in gt_intervals:
                    if not (r_end <= start or r_start >= end):
                        matched_label = lbl
                        if r_start == start:
                            is_begin = True
                        break

                if matched_label == "O":
                    token_labels_list.append("O")
                elif is_begin:
                    token_labels_list.append(f"B-{matched_label}")
                else:
                    if i > 0 and token_labels_list[-1] in (f"B-{matched_label}", f"I-{matched_label}"):
                        token_labels_list.append(f"I-{matched_label}")
                    else:
                        token_labels_list.append(f"B-{matched_label}")

        # Add context window features (+-1, +-2)
        n_tokens = len(token_features_list)
        final_features = []
        for i in range(n_tokens):
            curr_feat = dict(token_features_list[i])

            # Window -1
            if i > 0:
                prev = token_features_list[i - 1]
                curr_feat["-1:word"] = prev["word"]
                curr_feat["-1:is_digit"] = prev["is_digit"]
                curr_feat["-1:s1_regex"] = prev["s1_regex"]
                curr_feat["-1:s2_trie"] = prev["s2_trie"]
            else:
                curr_feat["BOS"] = True

            # Window -2
            if i > 1:
                prev2 = token_features_list[i - 2]
                curr_feat["-2:word"] = prev2["word"]
                curr_feat["-2:s1_regex"] = prev2["s1_regex"]
                curr_feat["-2:s2_trie"] = prev2["s2_trie"]

            # Window +1
            if i < n_tokens - 1:
                nxt = token_features_list[i + 1]
                curr_feat["+1:word"] = nxt["word"]
                curr_feat["+1:is_digit"] = nxt["is_digit"]
                curr_feat["+1:s1_regex"] = nxt["s1_regex"]
                curr_feat["+1:s2_trie"] = nxt["s2_trie"]
            else:
                curr_feat["EOS"] = True

            # Window +2
            if i < n_tokens - 2:
                nxt2 = token_features_list[i + 2]
                curr_feat["+2:word"] = nxt2["word"]
                curr_feat["+2:s1_regex"] = nxt2["s1_regex"]
                curr_feat["+2:s2_trie"] = nxt2["s2_trie"]

            final_features.append(curr_feat)

        token_offsets = [
            (t["text"], t["raw_start"], t["raw_end"]) for t in token_data
        ]

        return final_features, token_labels_list, token_offsets
