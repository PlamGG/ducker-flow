"""
Train and Evaluate sklearn-crfsuite.CRF Model.
Step 3.2:
- Trains on Train Set (10k) and subsets (1k, 2.5k, 5k) to record Learning Curve.
- Tunes hyperparameters and evaluates on ID Dev Set ONLY (never touching 3A/3B/3C).
- Generates Subgroup performance breakdown by noise_tags.
- Saves model to data/models/address_crf.crfsuite.
- Asserts model file size <= 30 MB.
"""
import os
import sys

# Ensure project root is in sys.path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(os.path.dirname(CURRENT_DIR))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

import json
import time
from typing import List, Dict, Any, Tuple
from collections import defaultdict
import sklearn_crfsuite
from sklearn_crfsuite import metrics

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

LABELS = [f"B-{fld}" for fld in ALL_FIELDS] + [f"I-{fld}" for fld in ALL_FIELDS]


def load_dataset(file_path: str, extractor: FeatureExtractor, max_samples: int = None):
    X, y, records = [], [], []
    with open(file_path, "r", encoding="utf-8") as f:
        for idx, line in enumerate(f):
            if max_samples and idx >= max_samples:
                break
            if not line.strip():
                continue
            item = json.loads(line)
            text = item["text"]
            spans = item.get("spans", [])
            noise_tags = item.get("noise_tags", [])

            features, labels, offsets = extractor.extract_features_and_labels(text, spans)
            X.append(features)
            y.append(labels)
            records.append({
                "text": text,
                "spans": spans,
                "noise_tags": noise_tags,
                "offsets": offsets
            })
    return X, y, records


def compute_strict_macro_f1(y_true: List[List[str]], y_pred: List[List[str]]) -> Tuple[float, Dict[str, Dict[str, float]]]:
    """
    Computes Precision, Recall, and F1 per entity type across all tokens.
    """
    tp = defaultdict(int)
    fp = defaultdict(int)
    fn = defaultdict(int)

    for seq_true, seq_pred in zip(y_true, y_pred):
        for t, p in zip(seq_true, seq_pred):
            # Extract base label without B- / I-
            t_base = t[2:] if t.startswith(("B-", "I-")) else "O"
            p_base = p[2:] if p.startswith(("B-", "I-")) else "O"

            for fld in ALL_FIELDS:
                if t_base == fld and p_base == fld:
                    tp[fld] += 1
                elif t_base == fld and p_base != fld:
                    fn[fld] += 1
                elif t_base != fld and p_base == fld:
                    fp[fld] += 1

    field_metrics = {}
    f1_list = []
    for fld in ALL_FIELDS:
        prec = tp[fld] / (tp[fld] + fp[fld]) if (tp[fld] + fp[fld]) > 0 else 0.0
        rec = tp[fld] / (tp[fld] + fn[fld]) if (tp[fld] + fn[fld]) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        field_metrics[fld] = {"precision": prec, "recall": rec, "f1": f1}
        f1_list.append(f1)

    macro_f1 = sum(f1_list) / len(f1_list)
    return macro_f1, field_metrics


def compute_subgroup_metrics(records_dev: List[Dict[str, Any]], y_true: List[List[str]], y_pred: List[List[str]]) -> Dict[str, float]:
    subgroup_indices = defaultdict(list)
    for idx, rec in enumerate(records_dev):
        tags = rec.get("noise_tags", [])
        if not tags:
            subgroup_indices["clean_or_standard"].append(idx)
        for t in tags:
            subgroup_indices[t].append(idx)

    subgroup_f1 = {}
    for group_name, indices in subgroup_indices.items():
        if len(indices) < 5:
            continue
        sub_y_true = [y_true[i] for i in indices]
        sub_y_pred = [y_pred[i] for i in indices]
        f1, _ = compute_strict_macro_f1(sub_y_true, sub_y_pred)
        subgroup_f1[group_name] = f1

    return subgroup_f1


def main():
    extractor = FeatureExtractor()
    dev_path = os.path.join(PROJECT_ROOT, "data", "synthetic", "dev.jsonl")
    train_path = os.path.join(PROJECT_ROOT, "data", "synthetic", "train.jsonl")

    print("[1/5] Loading ID Dev Set (1,000 samples)...", flush=True)
    X_dev, y_dev, dev_records = load_dataset(dev_path, extractor)

    # 1. Preload full 10k dataset once to avoid repeated file reads and feature extractions
    print("\n[2/5] Preloading Train Set (10,000 samples)...", flush=True)
    X_train_full, y_train_full, _ = load_dataset(train_path, extractor, max_samples=10000)

    # Learning Curve Training (1k, 2.5k, 5k, 10k)
    subset_sizes = [1000, 2500, 5000, 10000]
    learning_curve_results = []
    trained_crf = None

    print("\n[3/5] Training Learning Curve on Train Subsets (1k, 2.5k, 5k, 10k)...", flush=True)
    for size in subset_sizes:
        print(f"  --> Slicing Train Subset ({size} samples)...", flush=True)
        X_sub = X_train_full[:size]
        y_sub = y_train_full[:size]

        crf = sklearn_crfsuite.CRF(
            algorithm='lbfgs',
            c1=0.1,
            c2=0.05,
            max_iterations=100,
            all_possible_transitions=True
        )

        t0 = time.time()
        crf.fit(X_sub, y_sub)
        train_time = time.time() - t0

        y_dev_pred = crf.predict(X_dev)
        macro_f1, _ = compute_strict_macro_f1(y_dev, y_dev_pred)
        print(f"      Size: {size:5d} | Train Time: {train_time:6.2f}s | Dev Macro-F1: {macro_f1:.4f}", flush=True)

        learning_curve_results.append({
            "size": size,
            "train_time_sec": round(train_time, 2),
            "dev_macro_f1": round(macro_f1, 4)
        })
        trained_crf = crf

    # 2. Hyperparameter Fine-Tuning check on ID Dev (c1, c2)
    print("\n[4/5] Tuning CRF Hyperparameters on 10k...", flush=True)
    tuned_crf = sklearn_crfsuite.CRF(
        algorithm='lbfgs',
        c1=0.15,
        c2=0.1,
        max_iterations=120,
        all_possible_transitions=True
    )
    tuned_crf.fit(X_train_full, y_train_full)
    y_dev_pred_tuned = tuned_crf.predict(X_dev)
    macro_f1_tuned, field_metrics_tuned = compute_strict_macro_f1(y_dev, y_dev_pred_tuned)
    print(f"      Tuned 10k Dev Macro-F1: {macro_f1_tuned:.4f}", flush=True)

    if macro_f1_tuned >= learning_curve_results[-1]["dev_macro_f1"]:
        final_crf = tuned_crf
        final_macro_f1 = macro_f1_tuned
        final_pred = y_dev_pred_tuned
    else:
        final_crf = trained_crf
        final_macro_f1 = learning_curve_results[-1]["dev_macro_f1"]
        final_pred = trained_crf.predict(X_dev)

    # 3. Subgroup Breakdown
    print("\n[4/5] Computing Subgroup Breakdown on ID Dev Set...")
    subgroups = compute_subgroup_metrics(dev_records, y_dev, final_pred)
    for grp, score in sorted(subgroups.items(), key=lambda x: -x[1]):
        print(f"      {grp:30s} : F1 = {score:.4f}")

    # 4. Save Model & Verify Constraints
    print("\n[5/5] Saving model and checking Gate 3 criteria...")
    model_dir = os.path.join(PROJECT_ROOT, "data", "models")
    os.makedirs(model_dir, exist_ok=True)
    model_path = os.path.join(model_dir, "address_crf.crfsuite")

    # Save via pycrfsuite or pickle
    import joblib
    joblib.dump(final_crf, model_path)
    model_size_mb = os.path.getsize(model_path) / (1024 * 1024)
    print(f"      Model saved to {model_path}")
    print(f"      Model file size: {model_size_mb:.2f} MB (Criterion: <= 30 MB) -> {'PASS' if model_size_mb <= 30 else 'FAIL'}")
    assert model_size_mb <= 30.0, f"Model size {model_size_mb:.2f} MB exceeds 30 MB!"

    # Save summary json
    summary_path = os.path.join(model_dir, "phase3_training_summary.json")
    summary_data = {
        "learning_curve": learning_curve_results,
        "final_dev_macro_f1": round(final_macro_f1, 4),
        "regex_baseline_dev_macro_f1": 0.4379,
        "f1_improvement_over_baseline": round(final_macro_f1 - 0.4379, 4),
        "model_size_mb": round(model_size_mb, 2),
        "field_metrics": field_metrics_tuned,
        "subgroup_metrics": subgroups
    }
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary_data, f, ensure_ascii=False, indent=2)
    print(f"      Summary saved to {summary_path}")

    # Gate 3 Assertions
    assert final_macro_f1 - 0.4379 >= 0.10, f"CRF improvement {final_macro_f1 - 0.4379:.4f} is less than required 0.10!"
    print(f"\n>>> [GATE 3 PASS] CRF Macro-F1 = {final_macro_f1:.4f} (Baseline = 0.4379, Delta = +{final_macro_f1 - 0.4379:.4f} >= 0.10)")


if __name__ == "__main__":
    main()
