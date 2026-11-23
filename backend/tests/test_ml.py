import pytest
from backend.app.ml.feature_extractor import extract_features_from_evidence, FEATURE_NAMES
from backend.app.ml.model import classifier

def test_feature_extraction():
    evidence_map = {
        "url_analysis": {
            "raw_metrics": {
                "url_length": 65,
                "path_length": 12,
                "domain_entropy": 3.7,
                "path_entropy": 2.0,
                "is_ip": False,
                "tld": "xyz",
                "matched_keywords": ["kyc", "sbi"],
                "subdomain_count": 3,
                "hyphen_count": 2
            }
        },
        "domain_intel": {
            "raw_metrics": {"domain_age_days": 10, "is_squatting": True}
        },
        "reputation": {
            "raw_metrics": {"virustotal": {"malicious": 8, "total_vendors": 85}}
        },
        "dns_infra": {
            "raw_metrics": {"has_mx_records": False, "dns_ttl": 120, "asn": "Bulletproof Host"}
        },
        "threat_intel": {
            "raw_metrics": {"mapped_techniques": [{"id": "T1566.002"}], "threat_actor": "UNC-FinPhish"}
        },
        "episodic_memory": {
            "raw_metrics": {"similarity_score": 0.88, "node_count": 6}
        },
        "visual_analysis": {
            "raw_metrics": {"domain_brand_match": False, "has_credential_form": True, "visual_urgency_detected": True}
        },
        "debate_verification": {
            "confidence": 0.95
        }
    }

    features = extract_features_from_evidence(evidence_map)
    assert len(features) == len(FEATURE_NAMES)
    assert len(features) == 24

    risk_prob, confidence, factors = classifier.predict_risk(features)
    assert 0.0 <= risk_prob <= 1.0
    assert risk_prob >= 0.70  # Should be flagged high risk
    assert 0.0 <= confidence <= 1.0
    assert len(factors) > 0
