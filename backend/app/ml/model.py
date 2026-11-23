import math
import logging
from typing import List, Dict, Any, Tuple
from backend.app.ml.feature_extractor import FEATURE_NAMES

logger = logging.getLogger("amacti.ml.model")

class PhishingRiskClassifier:
    def __init__(self):
        self.feature_weights = {
            "url_length": 0.04,
            "path_length": 0.03,
            "domain_entropy": 0.08,
            "path_entropy": 0.04,
            "is_ip": 0.12,
            "suspicious_tld_flag": 0.10,
            "matched_keywords_count": 0.14,
            "subdomain_depth": 0.05,
            "hyphen_count": 0.05,
            "domain_age_days": -0.15,
            "is_brand_squatting": 0.22,
            "virustotal_malicious_ratio": 0.25,
            "abuseipdb_score": 0.18,
            "has_mx_records": -0.14,
            "dns_ttl": -0.05,
            "is_bulletproof_asn": 0.15,
            "mitre_technique_count": 0.10,
            "threat_actor_linked": 0.15,
            "episodic_campaign_similarity": 0.24,
            "episodic_node_overlap": 0.06,
            "visual_logo_impersonation": 0.28,
            "has_credential_form": 0.20,
            "visual_urgency_banner": 0.12,
            "debate_prosecutor_confidence": 0.10
        }
        self.bias = -0.50

    def predict_risk(self, features: List[float]) -> Tuple[float, float, List[Dict[str, Any]]]:
        raw_score = self.bias
        contributions = []

        for name, val in zip(FEATURE_NAMES, features):
            weight = self.feature_weights.get(name, 0.0)

            # Normalize values
            norm_val = val
            if name == "domain_age_days":
                norm_val = 1.0 if val < 30 else (0.5 if val < 90 else -0.5)
            elif name == "domain_entropy":
                norm_val = 1.0 if val > 3.85 else 0.0
            elif name == "path_entropy":
                norm_val = 1.0 if val > 3.5 else 0.0
            elif name == "dns_ttl":
                norm_val = 1.0 if val <= 300 else 0.0
            elif name == "url_length":
                norm_val = min(1.0, val / 100.0) if val > 60 else 0.0
            elif name == "path_length":
                norm_val = min(1.0, val / 40.0) if val > 20 else 0.0
            elif name == "matched_keywords_count":
                norm_val = min(1.0, val / 3.0)
            elif name == "subdomain_depth":
                norm_val = min(1.0, max(0.0, (val - 2) / 3.0))

            contrib = weight * norm_val
            raw_score += contrib
            if abs(contrib) > 0.01:
                contributions.append({
                    "feature": name,
                    "value": round(val, 2),
                    "impact": round(contrib, 3)
                })

        # Sigmoid calibration to [0.0, 1.0]
        calibrated_prob = 1.0 / (1.0 + math.exp(-max(-6.0, min(6.0, raw_score * 3.2))))

        # High confidence when extreme, slightly lower when near decision boundary 0.5
        distance_from_boundary = abs(calibrated_prob - 0.5) * 2.0
        confidence = 0.80 + (distance_from_boundary * 0.18)

        contributions.sort(key=lambda x: abs(x["impact"]), reverse=True)
        return round(calibrated_prob, 4), round(confidence, 4), contributions[:8]

classifier = PhishingRiskClassifier()
