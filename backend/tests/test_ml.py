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


@pytest.mark.asyncio
async def test_phase6_offline_replay_evaluation_suite():
    from backend.app.benchmarks.offline_eval_suite import (
        load_replay_corpus,
        verify_corpus_isolation_and_no_label_leakage,
        run_offline_evaluation_suite,
    )

    corpus = load_replay_corpus()
    isolation = verify_corpus_isolation_and_no_label_leakage(corpus)
    assert isolation["passed"] is True
    assert isolation["label_leakage_cases"] == []
    assert isolation["domain_overlap"] == []
    assert isolation["campaign_overlap"] == []
    assert isolation["chronological_split_valid"] is True

    result = await run_offline_evaluation_suite()
    gates = result["regression_gates"]
    assert gates["all_passed"] is True
    assert result["retrieval_quality"]["simulated_leak_count"] == 0
    assert result["answer_quality"]["score_math_valid_rate"] == 1.0
    assert result["answer_quality"]["citation_valid_rate"] == 1.0
    assert result["verdict_quality_eval_split"]["benign_lookalike_fpr"] == 0.0
    assert result["workflow_quality"]["total_duplicate_calls"] == 0
    assert len(result["model_comparison"]) == 4
    assert "agent_quality_summary" in result
    assert result["agent_quality_summary"]["total_missed_evidence"] == 0
    assert result["agent_quality_summary"]["total_guardrail_false_blocks"] == 0

