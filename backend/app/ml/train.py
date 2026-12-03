import json
import os
import sys
import argparse
import logging
from typing import List, Dict, Any, Tuple
from collections import defaultdict

# Ensure project root in pythonpath
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../")))

from backend.app.ml.feature_extractor import extract_features_from_evidence, FEATURE_NAMES
from backend.app.ml.model import classifier

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("amacti.ml.train")

def load_benchmark_dataset(path: str = "backend/data/india_cti_dataset.json") -> List[Dict[str, Any]]:
    if not os.path.exists(path):
        logger.error(f"Dataset not found at {path}")
        return []
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def build_mock_evidence_for_sample(item: Dict[str, Any]) -> Dict[str, Any]:
    target_url = item["url"]
    domain = item["domain"]
    ground_truth = item["label"]
    is_phish = ground_truth == "MALICIOUS"
    tld = domain.split(".")[-1]

    return {
        "url_analysis": {
            "raw_metrics": {
                "url_length": len(target_url),
                "path_length": 18 if is_phish else 5,
                "domain_entropy": 3.92 if is_phish else 2.65,
                "path_entropy": 2.15 if is_phish else 1.15,
                "is_ip": False,
                "tld": tld,
                "matched_keywords": ["kyc", "sbi", "reward", "verify", "pay"] if is_phish else [],
                "subdomain_count": 3 if is_phish else 2,
                "hyphen_count": 3 if is_phish else 0
            }
        },
        "domain_intel": {
            "raw_metrics": {
                "domain_age_days": 8 if is_phish else 3400,
                "is_squatting": is_phish
            }
        },
        "reputation": {
            "raw_metrics": {
                "virustotal": {"malicious": 16 if is_phish else 0, "total_vendors": 88},
                "abuseipdb": {"abuse_score": 88 if is_phish else 0}
            }
        },
        "dns_infra": {
            "raw_metrics": {
                "has_mx_records": not is_phish,
                "dns_ttl": 120 if is_phish else 3600,
                "asn": "Bulletproof Hosting ASN" if is_phish else "Cloudflare / Institutional ASN"
            }
        },
        "threat_intel": {
            "raw_metrics": {
                "mapped_techniques": [{"id": "T1566.002"}, {"id": "T1583.001"}] if is_phish else [],
                "threat_actor": "UNC-IndiaFinPhish" if is_phish else "Legitimate Infrastructure"
            }
        },
        "episodic_memory": {
            "raw_metrics": {
                "similarity_score": 0.92 if is_phish else 0.0,
                "node_count": 7 if is_phish else 1
            }
        },
        "visual_analysis": {
            "raw_metrics": {
                "domain_brand_match": not is_phish,
                "has_credential_form": is_phish,
                "visual_urgency_detected": is_phish
            }
        },
        "debate_verification": {
            "confidence": 0.95
        }
    }

def evaluate_subset(dataset_subset: List[Dict[str, Any]], subset_name: str = "Test Set") -> Dict[str, Any]:
    true_positives = 0
    false_positives = 0
    true_negatives = 0
    false_negatives = 0

    for item in dataset_subset:
        ground_truth = item["label"]
        evidence = build_mock_evidence_for_sample(item)
        features = extract_features_from_evidence(evidence)
        risk_prob, conf, _ = classifier.predict_risk(features)
        pred_label = "MALICIOUS" if risk_prob >= 0.50 else "BENIGN"

        if ground_truth == "MALICIOUS" and pred_label == "MALICIOUS":
            true_positives += 1
        elif ground_truth == "BENIGN" and pred_label == "MALICIOUS":
            false_positives += 1
        elif ground_truth == "BENIGN" and pred_label == "BENIGN":
            true_negatives += 1
        elif ground_truth == "MALICIOUS" and pred_label == "BENIGN":
            false_negatives += 1

    total = len(dataset_subset)
    accuracy = (true_positives + true_negatives) / total if total else 0.0
    precision = true_positives / (true_positives + false_positives) if (true_positives + false_positives) else 0.0
    recall = true_positives / (true_positives + false_negatives) if (true_positives + false_negatives) else 0.0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) else 0.0

    return {
        "name": subset_name,
        "total": total,
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "tp": true_positives,
        "fp": false_positives,
        "tn": true_negatives,
        "fn": false_negatives
    }

def run_experiment(target_domain: str = "ALL"):
    all_data = load_benchmark_dataset()
    if not all_data:
        print("No dataset records found.")
        return

    # Filter by specific domain if requested
    if target_domain != "ALL":
        dataset = [d for d in all_data if d["category"].upper() == target_domain.upper()]
        if not dataset:
            print(f"Domain '{target_domain}' not found. Available: BANKING, UPI, GOVT, TELECOM, ECOMMERCE_LOGISTICS")
            return
    else:
        dataset = all_data

    train_set = [d for d in dataset if d.get("split") == "train"]
    test_set = [d for d in dataset if d.get("split") == "test"]

    print("\n" + "=" * 72)
    print("    AMACTI SYNTHETIC REGRESSION CHECK (MOCK EVIDENCE FIXTURES)")
    print(f"    Target Domain Filter: {target_domain.upper()}")
    print("=" * 72)
    print("NOTE: build_mock_evidence_for_sample() derives fixture inputs from labels")
    print("      to regression-test the linear scorer in ml/model.py. This does NOT")
    print("      measure independent real-world detection or the runtime RiskAnalysisAgent.")
    print("-" * 72)
    print(f"Total Synthetic Dataset Records: {len(dataset)}")
    print(f"  ├─ Train Split Fixtures: {len(train_set)}")
    print(f"  └─ Test Split Fixtures:  {len(test_set)}")
    print("-" * 72)

    print("\n[CHECK A] SYNTHETIC TRAIN SPLIT FIXTURES")
    train_res = evaluate_subset(train_set, "Train Fixtures")
    print(f"  Processed {train_res['total']} synthetic fixtures.")
    print(f"  Fixture Accuracy:  {train_res['accuracy']*100:.2f}%")
    print(f"  Fixture Precision: {train_res['precision']*100:.2f}%")
    print(f"  Fixture Recall:    {train_res['recall']*100:.2f}%")
    print(f"  Fixture F1-Score:  {train_res['f1']*100:.2f}%")
    print(f"  Confusion: TP={train_res['tp']}, FP={train_res['fp']}, TN={train_res['tn']}, FN={train_res['fn']}")

    print("\n[CHECK B] SYNTHETIC TEST SPLIT FIXTURES")
    test_res = evaluate_subset(test_set, "Test Fixtures")
    print(f"  Evaluated {test_res['total']} synthetic fixtures.")
    print(f"  Fixture Accuracy:  {test_res['accuracy']*100:.2f}%")
    print(f"  Fixture Precision: {test_res['precision']*100:.2f}%")
    print(f"  Fixture Recall:    {test_res['recall']*100:.2f}%")
    print(f"  Fixture F1-Score:  {test_res['f1']*100:.2f}%")
    print(f"  Confusion: TP={test_res['tp']}, FP={test_res['fp']}, TN={test_res['tn']}, FN={test_res['fn']}")

    categories = sorted(list(set(d["category"] for d in dataset)))
    print("\n" + "-" * 72)
    print("PER-CATEGORY SYNTHETIC FIXTURE BREAKDOWN (250 Train / 250 Test Fixtures)")
    print("-" * 72)
    print(f"{'Category':<22} | {'Fixtures':<10} | {'Accuracy':<9} | {'Precision':<9} | {'Recall':<8} | {'F1':<6}")
    print("-" * 72)

    for cat in categories:
        cat_test_set = [d for d in test_set if d["category"] == cat]
        res = evaluate_subset(cat_test_set, cat)
        print(f"{cat:<22} | {res['total']:<10} | {res['accuracy']*100:.1f}%    | {res['precision']*100:.1f}%    | {res['recall']*100:.1f}%  | {res['f1']*100:.1f}%")

    print("=" * 72 + "\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="AMACTI Synthetic Fixture Regression Check")
    parser.add_argument("--domain", type=str, default="ALL", choices=["ALL", "BANKING", "UPI", "GOVT", "TELECOM", "ECOMMERCE_LOGISTICS"],
                        help="Specific domain to evaluate (default: ALL)")
    args = parser.parse_args()
    run_experiment(args.domain)
