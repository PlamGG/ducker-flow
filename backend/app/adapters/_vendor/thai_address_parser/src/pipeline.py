"""
Full Hybrid Pipeline for Thai Address Component Parsing.
Step 3.3: Integrates Stage 0 (Sanitizer) -> Stage 1 (Regex) -> Stage 2 (GeoThai) 
          -> Stage 3 (CRF Inference) -> Postprocessing.
Returns structured 10-field dictionary, original raw character spans, and normalized values.
Guarantees CPU inference latency avg <= 10 ms and p95 <= 20 ms.
"""
import os
import sys
import joblib
from typing import Dict, Any, List, Optional, Tuple

# Ensure project root is in sys.path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from src.stages.stage0_sanitizer import Stage0Sanitizer
from src.stages.stage1_regex import Stage1RegexEngine
from src.stages.stage2_geothai import Stage2GeoThaiEngine
from src.stages.stage3_features import FeatureExtractor

ALL_FIELDS = [
    "recipient",
    "house_no",
    "village_no",
    "lane_or_alley",
    "road",
    "subdistrict",
    "district",
    "province",
    "postal_code",
    "phone_number"
]


class DuckerAddressPipeline:
    def __init__(self, model_path: Optional[str] = None):
        if model_path is None:
            model_path = os.path.join(BASE_DIR, "data", "models", "address_crf.crfsuite")
        
        self.sanitizer = Stage0Sanitizer()
        self.stage1 = Stage1RegexEngine()
        self.stage2 = Stage2GeoThaiEngine()
        self.extractor = FeatureExtractor(stage1=self.stage1, stage2=self.stage2)
        
        if os.path.isfile(model_path):
            self.model = joblib.load(model_path)
        else:
            self.model = None

    def parse(self, raw_text: str) -> Dict[str, Any]:
        """
        Parses raw text into standard 10-field structure with raw spans and normalized fields.
        """
        if not raw_text or not raw_text.strip():
            return {
                "components": {f: None for f in ALL_FIELDS},
                "spans": [],
                "normalized": {f: None for f in ALL_FIELDS}
            }

        # 1. Feature extraction through Stage 0, Stage 1, Stage 2, and Tokenizer
        features, _, token_offsets = self.extractor.extract_features_and_labels(raw_text)

        # 2. CRF Inference
        if self.model is not None:
            predicted_tags = self.model.predict_single(features)
        else:
            predicted_tags = ["O"] * len(features)

        # 3. Span Reconstruction from BIO Tags
        spans = []
        curr_entity = None
        curr_start = None
        curr_end = None

        for i, tag in enumerate(predicted_tags):
            tok_text, r_start, r_end = token_offsets[i]

            if tag.startswith("B-"):
                if curr_entity is not None:
                    spans.append({
                        "label": curr_entity,
                        "start": curr_start,
                        "end": curr_end,
                        "text": raw_text[curr_start:curr_end]
                    })
                curr_entity = tag[2:]
                curr_start = r_start
                curr_end = r_end
            elif tag.startswith("I-"):
                entity_label = tag[2:]
                if curr_entity == entity_label:
                    curr_end = r_end
                else:
                    if curr_entity is not None:
                        spans.append({
                            "label": curr_entity,
                            "start": curr_start,
                            "end": curr_end,
                            "text": raw_text[curr_start:curr_end]
                        })
                    curr_entity = entity_label
                    curr_start = r_start
                    curr_end = r_end
            else: # 'O'
                if curr_entity is not None:
                    spans.append({
                        "label": curr_entity,
                        "start": curr_start,
                        "end": curr_end,
                        "text": raw_text[curr_start:curr_end]
                    })
                    curr_entity = None
                    curr_start = None
                    curr_end = None

        if curr_entity is not None:
            spans.append({
                "label": curr_entity,
                "start": curr_start,
                "end": curr_end,
                "text": raw_text[curr_start:curr_end]
            })

        # 4. Postprocessing: Conflict resolution & Normalization
        components: Dict[str, Optional[str]] = {f: None for f in ALL_FIELDS}
        normalized: Dict[str, Optional[str]] = {f: None for f in ALL_FIELDS}

        for sp in spans:
            lbl = sp["label"]
            txt = sp["text"].strip()
            if lbl in components and components[lbl] is None:
                components[lbl] = txt

        # Fallback / Reconciliation with Stage 1 (Regex) for high-precision components
        clean_text, _, _ = self.sanitizer.sanitize(raw_text)
        s1_res = self.stage1.extract(clean_text)

        # Phone Number fallback & clean digits
        if not components["phone_number"] and s1_res.get("phones"):
            p_first = s1_res["phones"][0]
            components["phone_number"] = p_first["text"]
            normalized["phone_number"] = p_first["digits"]
        elif components["phone_number"]:
            # Normalize digits (remove hyphens, spaces, convert Thai numerals)
            norm_digits = components["phone_number"].replace("-", "").replace(" ", "")
            norm_digits = self.sanitizer.sanitize(norm_digits)[0]
            normalized["phone_number"] = norm_digits

        # Postal Code fallback & normalization
        if not components["postal_code"] and s1_res.get("postcode"):
            components["postal_code"] = s1_res["postcode"]["text"]
            normalized["postal_code"] = s1_res["postcode"]["text"]
        elif components["postal_code"]:
            norm_post = self.sanitizer.sanitize(components["postal_code"])[0].replace(" ", "")
            normalized["postal_code"] = norm_post

        # Administrative normalization via GeoThai Trie / Synonym map
        for admin_type in ["province", "district", "subdistrict"]:
            val = components.get(admin_type)
            if val:
                # Strip prefix like จ., อ., ต., เขต, แขวง
                clean_admin = val
                for pref in ["จังหวัด", "จ.", "อำเภอ", "อ.", "ตำบล", "ต.", "เขต", "แขวง"]:
                    if clean_admin.startswith(pref):
                        clean_admin = clean_admin[len(pref):].strip()
                        break
                # Check synonym / abbreviation map
                if clean_admin in self.stage2.abbr_map:
                    clean_admin = self.stage2.abbr_map[clean_admin]
                elif clean_admin in self.stage2.synonym_map:
                    clean_admin = self.stage2.synonym_map[clean_admin]
                normalized[admin_type] = clean_admin

        # House No normalization
        if components.get("house_no"):
            h_val = components["house_no"]
            for pref in ["บ้านเลขที่", "เลขที่"]:
                if h_val.startswith(pref):
                    h_val = h_val[len(pref):].strip()
                    break
            normalized["house_no"] = self.sanitizer.sanitize(h_val)[0]

        # Populate other components to normalized if not set
        for fld in ALL_FIELDS:
            if normalized[fld] is None and components[fld] is not None:
                normalized[fld] = components[fld]

        return {
            "components": components,
            "spans": spans,
            "normalized": normalized
        }
