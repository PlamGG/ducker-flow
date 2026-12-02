"""
Stage 2: GeoThai Matching & Trie Engine
- Prefix Trie matching for Subdistricts, Districts, and Provinces (from 80% Train/Dev Lexicon)
- Abbreviation Map (e.g. กทม -> กรุงเทพมหานคร, ขก -> ขอนแก่น, ชบ -> ชลบุรี)
- Synonym / Alternative spelling map
- Stopwords / Context Traps handling ("เมือง", "เลย", "แพร่", "ร้านลาบขอนแก่น")
- Implicit District Resolution (Subdistrict + Postcode -> infer District)
- Rapidfuzz fuzzy matching for typo tolerance (constrained by Postcode)
"""
import os
import json
import re
from typing import Dict, List, Optional, Tuple, Any
from rapidfuzz import process, fuzz


class TrieNode:
    def __init__(self):
        self.children: Dict[str, TrieNode] = {}
        self.is_end: bool = False
        self.entity_type: Optional[str] = None  # 'province', 'district', 'subdistrict'
        self.standard_name: Optional[str] = None
        self.metadata: Dict[str, Any] = {}


class GeoTrie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word: str, entity_type: str, standard_name: str, metadata: Optional[Dict[str, Any]] = None):
        node = self.root
        for char in word:
            if char not in node.children:
                node.children[char] = TrieNode()
            node = node.children[char]
        node.is_end = True
        node.entity_type = entity_type
        node.standard_name = standard_name
        node.metadata = metadata or {}

    def search_longest_prefix(self, text: str, start_idx: int) -> Optional[Tuple[str, str, str, int, Dict[str, Any]]]:
        """
        Find the longest matching prefix starting at text[start_idx].
        Returns: (matched_text, entity_type, standard_name, end_idx, metadata) or None
        """
        node = self.root
        longest_match = None
        n = len(text)
        
        for i in range(start_idx, n):
            char = text[i]
            if char not in node.children:
                break
            node = node.children[char]
            if node.is_end:
                matched_str = text[start_idx:i+1]
                longest_match = (matched_str, node.entity_type, node.standard_name, i + 1, node.metadata)
                
        return longest_match


class Stage2GeoThaiEngine:
    def __init__(self, lexicon_dir: Optional[str] = None):
        if lexicon_dir is None:
            base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            lexicon_dir = os.path.join(base_dir, "data", "lexicon")
        
        self.lexicon_dir = lexicon_dir
        self.trie = GeoTrie()
        
        # 1. Abbreviation Map (Standard Thai Postal / Administrative Abbreviations)
        # Note: 2-letter province abbreviations require prefix or postal context
        self.abbr_map = {
            "กทม": "กรุงเทพมหานคร",
            "กทม.": "กรุงเทพมหานคร",
            "ขก": "ขอนแก่น",
            "ขก.": "ขอนแก่น",
            "ชบ": "ชลบุรี",
            "ชบ.": "ชลบุรี",
            "ชม": "เชียงใหม่",
            "ชม.": "เชียงใหม่",
            "นม": "นครราชสีมา",
            "นม.": "นครราชสีมา",
            "สป": "สมุทรปราการ",
            "สป.": "สมุทรปราการ",
            "นบ": "นนทบุรี",
            "นบ.": "นนทบุรี",
            "ปท": "ปทุมธานี",
            "ปท.": "ปทุมธานี",
            "ภก": "ภูเก็ต",
            "ภก.": "ภูเก็ต",
            "สข": "สงขลา",
            "สข.": "สงขลา"
        }

        # 2. Stopwords / Trap words that must not be tagged as administrative units
        # unless preceded by explicit administrative prefixes (จ., อ., ต., แขวง, เขต)
        self.stopwords_trap = {
            "เลย": "province",      # ambiguous with verb 'เลย'
            "แพร่": "province",     # ambiguous with verb 'แพร่'
            "เมือง": "district",    # ambiguous with common noun 'เมือง' (เมืองทอง, เมืองไทย)
            "กลาง": "subdistrict",  # ambiguous with adverb 'กลาง'
            "ใหม่": "subdistrict",  # ambiguous with adjective 'ใหม่'
            "ทอง": "subdistrict",   # ambiguous with noun 'ทอง'
            "ถนน": "subdistrict"    # ambiguous with common noun 'ถนน' (e.g. ต.ถนน จ.นครราชสีมา)
        }

        # 3. Contextual Non-Address Prefixes (e.g., Restaurant, Shop, Travel words)
        self.trap_context_prefixes = [
            "ร้าน", "ร้านลาบ", "ร้านอาหาร", "ก๋วยเตี๋ยว", "เที่ยว", "ไปเที่ยว",
            "แวะ", "สาขา", "ซื้อมาจาก", "กิน", "ทาน"
        ]

        # 4. Synonym Map
        self.synonym_map = {
            "กท": "กรุงเทพมหานคร",
            "กรุงเทพ": "กรุงเทพมหานคร",
            "โคราช": "นครราชสีมา",
            "แปดริ้ว": "ฉะเชิงเทรา",
            "ปากน้ำ": "สมุทรปราการ"
        }

        self._load_and_build_trie()

    def _load_and_build_trie(self):
        admin_path = os.path.join(self.lexicon_dir, "admin_lexicon.json")
        split_path = os.path.join(self.lexicon_dir, "lexicon_split_80_20.json")

        if not os.path.isfile(admin_path) or not os.path.isfile(split_path):
            raise FileNotFoundError(f"Lexicon files not found in {self.lexicon_dir}")

        with open(admin_path, "r", encoding="utf-8") as f:
            admin_data = json.load(f)

        with open(split_path, "r", encoding="utf-8") as f:
            split_data = json.load(f)

        # Use 80% train/dev split for subdistricts
        train_subdistricts = set(split_data["train_dev_80"]["subdistricts"])
        self.postcode_map = admin_data.get("postcode_map", {})
        
        # Build mapping: (subdistrict, province) -> district for implicit district resolution
        self.subdistrict_to_district = {}
        for p_code, entries in self.postcode_map.items():
            for e in entries:
                sub = e["subdistrict"]
                dist = e["district"]
                prov = e["province"]
                self.subdistrict_to_district[(sub, p_code)] = dist
                self.subdistrict_to_district[(sub, prov)] = dist

        # Insert Provinces (all 77)
        for p in admin_data["provinces"]:
            self.trie.insert(p, "province", p)
            self.trie.insert(f"จ.{p}", "province", p, {"has_prefix": True})
            self.trie.insert(f"จังหวัด{p}", "province", p, {"has_prefix": True})

        # Insert Districts
        for d in admin_data["districts"]:
            self.trie.insert(d, "district", d)
            self.trie.insert(f"อ.{d}", "district", d, {"has_prefix": True})
            self.trie.insert(f"อำเภอ{d}", "district", d, {"has_prefix": True})
            self.trie.insert(f"เขต{d}", "district", d, {"has_prefix": True})

        # Insert Subdistricts (from 80% train split)
        self.valid_subdistricts_80 = list(train_subdistricts)
        for s in train_subdistricts:
            self.trie.insert(s, "subdistrict", s)
            self.trie.insert(f"ต.{s}", "subdistrict", s, {"has_prefix": True})
            self.trie.insert(f"ตำบล{s}", "subdistrict", s, {"has_prefix": True})
            self.trie.insert(f"แขวง{s}", "subdistrict", s, {"has_prefix": True})

        # Insert Synonyms
        for syn, standard in self.synonym_map.items():
            self.trie.insert(syn, "province", standard)

    def match_entities(self, text: str, postcode_hint: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        Scan text and return matched administrative entities with trap protection.
        """
        matches = []
        i = 0
        n = len(text)

        while i < n:
            # 1. Check for Abbreviations (with context validation)
            abbr_matched = False
            for abbr, standard_prov in self.abbr_map.items():
                if text[i:].startswith(abbr):
                    abbr_len = len(abbr)
                    # Boundary check: not part of a larger Thai word unless dot
                    after_idx = i + abbr_len
                    valid_boundary = (after_idx >= n or text[after_idx] in [' ', '\n', '\t', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
                    
                    # 2-letter abbr requires explicit context: preceding prefix or followed by postcode/number
                    has_prov_prefix = (i >= 2 and text[max(0, i-2):i] in ["จ.", "จ "]) or (i >= 6 and text[max(0, i-6):i] == "จังหวัด")
                    followed_by_postcode = (postcode_hint is not None and postcode_hint in text[i:min(n, i+15)])
                    
                    if valid_boundary and (abbr.startswith("กทม") or has_prov_prefix or followed_by_postcode or (i >= 2 and text[max(0, i-2):i] in ["อ.", "ต."])):
                        matches.append({
                            "matched_text": abbr,
                            "entity_type": "province",
                            "standard_name": standard_prov,
                            "span": (i, after_idx),
                            "confidence": 0.95
                        })
                        i = after_idx
                        abbr_matched = True
                        break

            if abbr_matched:
                continue

            # 2. Check Trie longest prefix
            res = self.trie.search_longest_prefix(text, i)
            if res:
                matched_str, entity_type, standard_name, end_idx, meta = res
                
                # Check for Traps:
                is_trap = False

                # Trap check A: preceded by non-address restaurant/travel context (e.g. "ร้านลาบขอนแก่น", "ไปเที่ยวแพร่")
                for prefix in self.trap_context_prefixes:
                    p_len = len(prefix)
                    if i >= p_len and text[i - p_len:i] == prefix:
                        is_trap = True
                        break

                # Trap check B: Stopword trap ("เมือง", "เลย", "แพร่", "ถนน") without prefix
                if not is_trap and standard_name in self.stopwords_trap:
                    has_explicit_prefix = meta.get("has_prefix", False)
                    # Check preceding characters for "จ.", "อ.", "ต."
                    if not has_explicit_prefix:
                        pre_two = text[max(0, i-2):i]
                        pre_three = text[max(0, i-3):i]
                        if pre_two not in ["จ.", "อ.", "ต."] and pre_three not in ["เขต", "แขวง"]:
                            is_trap = True

                if not is_trap:
                    matches.append({
                        "matched_text": matched_str,
                        "entity_type": entity_type,
                        "standard_name": standard_name,
                        "span": (i, end_idx),
                        "confidence": 0.98 if meta.get("has_prefix") else 0.85
                    })
                    i = end_idx
                    continue

            i += 1

        # 3. Fuzzy matching for misspelled subdistricts (when postcode_hint is available)
        if postcode_hint and postcode_hint in self.postcode_map:
            valid_candidates = [e["subdistrict"] for e in self.postcode_map[postcode_hint]]
            # If no subdistrict was matched by Trie, attempt fuzzy match within candidate list
            has_subdistrict = any(m["entity_type"] == "subdistrict" for m in matches)
            if not has_subdistrict and valid_candidates:
                words = re.findall(r'[ก-๙]+', text)
                for w in words:
                    if len(w) >= 3:
                        best_match = process.extractOne(w, valid_candidates, scorer=fuzz.ratio)
                        if best_match and best_match[1] >= 75.0: # 75% similarity threshold
                            cand_name, score, _ = best_match
                            w_start = text.find(w)
                            matches.append({
                                "matched_text": w,
                                "entity_type": "subdistrict",
                                "standard_name": cand_name,
                                "span": (w_start, w_start + len(w)),
                                "confidence": score / 100.0,
                                "fuzzy_corrected": True
                            })
                            break

        # 4. Resolve Implicit District
        # If subdistrict is present along with postcode or province, but district is missing, infer district
        has_sub = next((m for m in matches if m["entity_type"] == "subdistrict"), None)
        has_dist = next((m for m in matches if m["entity_type"] == "district"), None)
        has_prov = next((m for m in matches if m["entity_type"] == "province"), None)

        if has_sub and not has_dist:
            sub_name = has_sub["standard_name"]
            inferred_dist = None
            if postcode_hint:
                inferred_dist = self.subdistrict_to_district.get((sub_name, postcode_hint))
            if not inferred_dist and has_prov:
                inferred_dist = self.subdistrict_to_district.get((sub_name, has_prov["standard_name"]))

            if inferred_dist:
                matches.append({
                    "matched_text": "",
                    "entity_type": "district",
                    "standard_name": inferred_dist,
                    "span": None,
                    "inferred": True,
                    "confidence": 0.90
                })

        return matches
