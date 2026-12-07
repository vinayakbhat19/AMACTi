import pytest
import asyncio
from backend.app.agents.url_agent import UrlAnalysisAgent
from backend.app.agents.domain_agent import DomainIntelAgent
from backend.app.agents.reputation_agent import ReputationAgent
from backend.app.agents.dns_agent import DnsInfrastructureAgent
from backend.app.agents.threat_intel_agent import ThreatIntelAgent
from backend.app.agents.visual_agent import VisualAnalysisAgent
from backend.app.agents.episodic_memory import EpisodicMemoryAgent
from backend.app.agents.debate_agent import DebateVerificationAgent
from backend.app.agents.risk_agent import RiskAnalysisAgent


@pytest.fixture(autouse=True)
def _disable_live_internet_tools_by_default(monkeypatch):
    from backend.app.config import settings
    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", False)

@pytest.mark.asyncio
async def test_url_analysis_agent():
    agent = UrlAnalysisAgent()
    phish_ev = await agent.run("http://sbi-kyc-update-login.xyz/verify", "sbi-kyc-update-login.xyz")
    assert phish_ev.risk_score >= 0.5
    assert len(phish_ev.findings) > 0
    assert "xyz" in phish_ev.raw_metrics["tld"]

    benign_ev = await agent.run("https://onlinesbi.sbi", "onlinesbi.sbi")
    assert benign_ev.risk_score <= 0.4

@pytest.mark.asyncio
async def test_domain_intel_agent(monkeypatch):
    import socket
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))])
    agent = DomainIntelAgent()
    ev = await agent.run("http://paytm-kyc-portal.top", "paytm-kyc-portal.top")
    assert ev.raw_metrics["is_squatting"] is True
    assert "Paytm" in ev.raw_metrics["impersonated_brand"]
    # Live mode must not invent WHOIS registrar/age
    assert ev.raw_metrics["domain_age_days"] is None
    assert ev.raw_metrics["registrar"] is None
    assert ev.field_provenance["whois"] == "Unavailable"
    assert ev.provenance == "Inferred"

    demo_ev = await agent.run("http://paytm-kyc-portal.top", "paytm-kyc-portal.top", {"demo_mode": True})
    assert demo_ev.provenance == "Simulated"
    assert demo_ev.raw_metrics["domain_age_days"] == 6

@pytest.mark.asyncio
async def test_threat_intel_agent():
    agent = ThreatIntelAgent()
    ev = await agent.run("http://sbi-kyc-update.xyz", "sbi-kyc-update.xyz")
    assert ev.verdict == "MALICIOUS"
    assert ev.provenance == "Inferred"
    assert ev.field_provenance["threat_actor_feed"] == "Unavailable"
    assert ev.raw_metrics["threat_actor"] is None
    assert ev.raw_metrics["campaign_tag"] is None
    assert len(ev.raw_metrics["mapped_techniques"]) > 0

@pytest.mark.asyncio
async def test_reputation_agent_unavailable_when_no_vt(monkeypatch):
    from backend.app.config import settings
    monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", "")
    agent = ReputationAgent()
    ev = await agent.run("http://sbi-kyc-update.xyz", "sbi-kyc-update.xyz")
    assert ev.provenance == "Unavailable"
    assert ev.verdict == "UNAVAILABLE"
    assert ev.raw_metrics["virustotal"] is None
    assert ev.raw_metrics["abuseipdb"] is None
    assert ev.raw_metrics["google_safebrowsing"] is None

    demo_ev = await agent.run("http://sbi-kyc-update.xyz", "sbi-kyc-update.xyz", {"demo_mode": True})
    assert demo_ev.provenance == "Simulated"
    assert demo_ev.raw_metrics["virustotal"] is not None

@pytest.mark.asyncio
async def test_dns_agent_no_invented_asn_mx_ttl(monkeypatch):
    import socket
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))])

    class DummySocket:
        def settimeout(self, t): pass
        def connect_ex(self, addr): return 1
        def close(self): pass

    monkeypatch.setattr(socket, "socket", lambda *a, **kw: DummySocket())
    monkeypatch.setattr(socket, "create_connection", lambda *a, **kw: (_ for _ in ()).throw(OSError("offline test")))

    agent = DnsInfrastructureAgent()
    ev = await agent.run("http://sbi-kyc-update.xyz", "sbi-kyc-update.xyz")
    assert ev.provenance == "Observed"
    assert ev.field_provenance["dns_resolution"] == "Observed"
    assert ev.field_provenance["asn_geoip"] == "Unavailable"
    assert ev.raw_metrics["asn"] is None
    assert ev.raw_metrics["has_mx_records"] is None
    assert ev.raw_metrics["dns_ttl"] is None
    assert ev.raw_metrics["nameservers"] == []

@pytest.mark.asyncio
async def test_episodic_memory_agent():
    agent = EpisodicMemoryAgent()
    # Live mode without Neo4j must return Unavailable and zero invented campaigns
    ev = await agent.run("http://sbi-reward-points-claim.xyz/sbi/verify", "sbi-reward-points-claim.xyz")
    assert ev.provenance == "Unavailable"
    assert ev.verdict == "UNAVAILABLE"
    assert ev.raw_metrics["matched_campaigns"] == []
    assert ev.raw_metrics["similarity_score"] == 0.0

    # Explicit demo_mode returns Simulated synthetic campaigns
    demo_ev = await agent.run("http://sbi-reward-points-claim.xyz/sbi/verify", "sbi-reward-points-claim.xyz", {"demo_mode": True})
    assert demo_ev.provenance == "Simulated"
    assert len(demo_ev.raw_metrics["matched_campaigns"]) > 0
    assert demo_ev.raw_metrics["node_count"] >= 5

@pytest.mark.asyncio
async def test_debate_verification_agent(monkeypatch):
    from backend.app.config import settings
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")

    agent = DebateVerificationAgent()
    # Normal path with no live LLM must return Unavailable and empty turns
    ev = await agent.run(
        "http://sbi-kyc-update.xyz",
        "sbi-kyc-update.xyz",
        {"evidence_map": {"visual_analysis": {"risk_score": 0.9, "raw_metrics": {"detected_brand": "SBI"}}}}
    )
    assert ev.provenance == "Unavailable"
    assert ev.verdict == "UNAVAILABLE"
    assert ev.raw_metrics["debate_turns"] == []

    # Explicit demo_mode=True returns Simulated template turns
    demo_ev = await agent.run(
        "http://sbi-kyc-update.xyz",
        "sbi-kyc-update.xyz",
        {"demo_mode": True, "evidence_map": {"visual_analysis": {"risk_score": 0.9, "raw_metrics": {"detected_brand": "SBI"}}}}
    )
    assert demo_ev.provenance == "Simulated"
    assert demo_ev.confidence is None
    assert len(demo_ev.raw_metrics["debate_turns"]) == 3
    assert demo_ev.raw_metrics["debate_turns"][0]["speaker"] == "Prosecutor"
    assert demo_ev.raw_metrics["debate_turns"][1]["speaker"] == "Defender"
    assert demo_ev.raw_metrics["debate_turns"][2]["speaker"] == "Chief Arbiter"


@pytest.mark.asyncio
async def test_normal_path_unavailable_fallbacks(monkeypatch):
    import socket
    from backend.app.config import settings
    from backend.app.services.browser_service import BrowserVisualService
    from backend.app.services.model_gateway import ModelGatewayService

    # 1. Domain registration & DNS metadata stay Unavailable (not "Observed") on NXDOMAIN/offline DNS failure
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: (_ for _ in ()).throw(socket.gaierror("offline test")))

    dom_ev = await DomainIntelAgent().run("http://nxdomain-test.xyz", "nxdomain-test.xyz")
    assert dom_ev.raw_metrics["registrar"] is None
    assert dom_ev.raw_metrics["country"] is None
    assert dom_ev.field_provenance["whois"] == "Unavailable"

    dns_ev = await DnsInfrastructureAgent().run("http://nxdomain-test.xyz", "nxdomain-test.xyz")
    assert dns_ev.raw_metrics["asn"] is None
    assert dns_ev.raw_metrics["hosting_country"] is None
    assert dns_ev.raw_metrics["has_mx_records"] is None
    assert dns_ev.raw_metrics["dns_ttl"] is None
    assert dns_ev.field_provenance["asn_geoip"] == "Unavailable"

    # 2. Failed browser output returns Unavailable instead of brand guesses or inflated risk
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    browser_svc = BrowserVisualService()
    vis_failed = await browser_svc.analyze_with_gpt4o_vision(
        "", "http://sbi-nxdomain.xyz", {"load_status": "FAILED", "error_code": "DNS_PROBE_FINISHED_NXDOMAIN"}, demo_mode=False
    )
    assert vis_failed["provenance"] == "Unavailable"
    assert vis_failed["brand_detected"] is None
    assert vis_failed["risk_score"] == 0.0

    # 3. ModelGateway in auto mode without live LLM returns Unavailable outside demo_mode
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    gw = ModelGatewayService()
    gw.mode = "auto"
    normal_gw_res = await gw.analyze_threat("http://sbi-kyc.xyz", "sbi-kyc.xyz", {}, demo_mode=False)
    assert normal_gw_res["overall_verdict"] == "UNAVAILABLE"
    assert normal_gw_res["provenance"] == "Unavailable"
    assert normal_gw_res["risk_score"] is None
    assert normal_gw_res["confidence"] is None
    assert normal_gw_res["fallback_unavailable"] is True

    demo_gw_res = await gw.analyze_threat("http://sbi-kyc.xyz", "sbi-kyc.xyz", {}, demo_mode=True)
    assert demo_gw_res["provenance"] == "Simulated"
    assert demo_gw_res["confidence"] is None

def test_risk_agent_insufficient_evidence_and_coverage_confidence():
    from backend.app.models.schemas import AgentEvidence
    risk = RiskAnalysisAgent()

    # 1. Unreachable host with no strong phishing signals -> INSUFFICIENT_EVIDENCE
    ev_unreachable = {
        "url_analysis": AgentEvidence(agent_id="url_analysis", agent_name="URL", verdict="BENIGN", risk_score=0.05, provenance="Observed"),
        "domain_intel": AgentEvidence(agent_id="domain_intel", agent_name="Domain", verdict="SUSPICIOUS", risk_score=0.60, provenance="Inferred", field_provenance={"whois": "Observed"}, raw_metrics={"is_squatting": False}),
        "dns_infra": AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="MALICIOUS", risk_score=0.85, provenance="Observed", raw_metrics={"dns_resolvable": False}),
        "reputation": AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "visual_analysis": AgentEvidence(agent_id="visual_analysis", agent_name="Visual", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable", raw_metrics={"has_screenshot": False}),
        "threat_intel": AgentEvidence(agent_id="threat_intel", agent_name="Threat", verdict="BENIGN", risk_score=0.20, provenance="Inferred"),
    }
    rep_unreach = risk.build_final_report("id-1", "https://unknown-offline-host.example", "unknown-offline-host.example", ev_unreachable)
    assert rep_unreach.overall_verdict == "INSUFFICIENT_EVIDENCE"
    assert rep_unreach.risk_tier == "INSUFFICIENT"
    assert rep_unreach.confidence <= 0.40

    # 2. Resolvable unknown site with missing reputation & visual inspection -> INSUFFICIENT_EVIDENCE (not BENIGN 0.92)
    ev_partial = {
        "url_analysis": AgentEvidence(agent_id="url_analysis", agent_name="URL", verdict="BENIGN", risk_score=0.05, provenance="Observed"),
        "domain_intel": AgentEvidence(agent_id="domain_intel", agent_name="Domain", verdict="BENIGN", risk_score=0.0, provenance="Inferred", field_provenance={"whois": "Unavailable"}, raw_metrics={"is_squatting": False}),
        "dns_infra": AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="BENIGN", risk_score=0.05, provenance="Observed", raw_metrics={"dns_resolvable": True, "tls_valid": True}),
        "reputation": AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "visual_analysis": AgentEvidence(agent_id="visual_analysis", agent_name="Visual", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable", raw_metrics={"has_screenshot": False}),
        "threat_intel": AgentEvidence(agent_id="threat_intel", agent_name="Threat", verdict="BENIGN", risk_score=0.20, provenance="Inferred"),
    }
    rep_partial = risk.build_final_report("id-2", "https://neutral-site.example", "neutral-site.example", ev_partial)
    assert rep_partial.overall_verdict == "INSUFFICIENT_EVIDENCE"
    assert rep_partial.confidence == 0.4

    # 3. Corroborated known benign domain -> BENIGN with observed coverage confidence (4/5 = 0.8)
    ev_benign = {
        "url_analysis": AgentEvidence(agent_id="url_analysis", agent_name="URL", verdict="BENIGN", risk_score=0.0, provenance="Observed"),
        "domain_intel": AgentEvidence(agent_id="domain_intel", agent_name="Domain", verdict="BENIGN", risk_score=0.0, provenance="Inferred", field_provenance={"whois": "Unavailable"}),
        "dns_infra": AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="BENIGN", risk_score=0.02, provenance="Observed", raw_metrics={"dns_resolvable": True, "tls_valid": True}),
        "reputation": AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="BENIGN", risk_score=0.02, provenance="Observed", raw_metrics={"virustotal": {"malicious": 0, "total_vendors": 88}}),
        "visual_analysis": AgentEvidence(agent_id="visual_analysis", agent_name="Visual", verdict="BENIGN", risk_score=0.04, provenance="Observed", raw_metrics={"has_screenshot": True, "has_credential_form": False}),
        "threat_intel": AgentEvidence(agent_id="threat_intel", agent_name="Threat", verdict="BENIGN", risk_score=0.0, provenance="Inferred"),
    }
    rep_benign = risk.build_final_report("id-3", "https://www.google.com", "www.google.com", ev_benign)
    assert rep_benign.overall_verdict == "BENIGN"
    assert rep_benign.confidence == 0.8

    # 4. High-risk lexical phishing + brand squatting remains MALICIOUS but confidence reflects partial sensor coverage
    ev_phish = {
        "url_analysis": AgentEvidence(agent_id="url_analysis", agent_name="URL", verdict="MALICIOUS", risk_score=0.90, provenance="Observed", raw_metrics={"matched_keywords": ["sbi", "kyc", "verify"]}),
        "domain_intel": AgentEvidence(agent_id="domain_intel", agent_name="Domain", verdict="MALICIOUS", risk_score=0.85, provenance="Inferred", field_provenance={"whois": "Unavailable"}, raw_metrics={"is_squatting": True}),
        "dns_infra": AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="MALICIOUS", risk_score=0.85, provenance="Observed", raw_metrics={"dns_resolvable": False}),
        "reputation": AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "visual_analysis": AgentEvidence(agent_id="visual_analysis", agent_name="Visual", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable", raw_metrics={"has_screenshot": False}),
        "threat_intel": AgentEvidence(agent_id="threat_intel", agent_name="Threat", verdict="MALICIOUS", risk_score=0.85, provenance="Inferred"),
    }
    rep_phish = risk.build_final_report("id-4", "http://sbi-kyc-update-login.xyz/verify", "sbi-kyc-update-login.xyz", ev_phish)
    assert rep_phish.overall_verdict == "MALICIOUS"
    assert rep_phish.confidence == 0.2


def test_score_explanation_recomputable_and_failed_tool_zero_weight():
    from backend.app.models.schemas import AgentEvidence
    risk = RiskAnalysisAgent()

    def assert_recomputable(report):
        exp = report.score_explanation
        assert exp is not None
        assert report.decision_matrix["score_explanation"]["final_score"] == exp.final_score
        recomputed_raw = round(exp.base_score + sum(c.delta_points for c in exp.contributions), 4)
        recomputed_capped = round(min(100.0, max(0.0, recomputed_raw)), 4)
        recomputed_final = int(round(recomputed_capped))
        assert recomputed_raw == exp.raw_sum_before_cap
        assert recomputed_capped == exp.capped_score
        assert recomputed_final == exp.final_score == report.risk_score
        assert exp.verdict == report.overall_verdict
        assert exp.threshold_applied
        assert "MALICIOUS" in exp.verdict_thresholds
        for c in exp.contributions:
            assert c.rule_id
            assert isinstance(c.supporting_evidence_ids, list)
            assert c.observed_or_derived_value
            assert c.signed_delta.startswith(("+", "-"))

    ev_failed_tools = {
        "url_analysis": AgentEvidence(evidence_id="ev:calc:url", agent_id="url_analysis", agent_name="URL", verdict="SUSPICIOUS", risk_score=0.50, provenance="Observed", raw_metrics={"matched_keywords": ["login"], "tld": "com"}),
        "domain_intel": AgentEvidence(evidence_id="ev:calc:dom", agent_id="domain_intel", agent_name="Domain", status="timed_out", verdict="UNAVAILABLE", risk_score=0.95, provenance="Unavailable"),
        "dns_infra": AgentEvidence(evidence_id="ev:calc:dns", agent_id="dns_infra", agent_name="DNS", verdict="BENIGN", risk_score=0.05, provenance="Observed", raw_metrics={"dns_resolvable": True, "tls_valid": True}),
        "reputation": AgentEvidence(evidence_id="ev:calc:rep", agent_id="reputation", agent_name="Rep", status="failed", verdict="UNAVAILABLE", risk_score=0.90, provenance="Unavailable"),
        "visual_analysis": AgentEvidence(evidence_id="ev:calc:vis", agent_id="visual_analysis", agent_name="Visual", verdict="BENIGN", risk_score=0.10, provenance="Observed", raw_metrics={"has_screenshot": True, "has_credential_form": False}),
        "threat_intel": AgentEvidence(evidence_id="ev:calc:threat", agent_id="threat_intel", agent_name="Threat", verdict="BENIGN", risk_score=0.20, provenance="Inferred"),
    }
    rep = risk.build_final_report("calc-1", "https://example.com/login", "example.com", ev_failed_tools)
    assert_recomputable(rep)

    # Timed-out & failed tools contribute 0 weight and 0.0 points even if raw risk_score was non-zero
    by_rule = {c.rule_id: c for c in rep.score_explanation.contributions}
    assert by_rule["SCORE_DOMAIN_INTEL_V1"].weight_pct == 0.0
    assert by_rule["SCORE_DOMAIN_INTEL_V1"].delta_points == 0.0
    assert by_rule["SCORE_DOMAIN_INTEL_V1"].active is False
    assert by_rule["SCORE_REPUTATION_V1"].weight_pct == 0.0
    assert by_rule["SCORE_REPUTATION_V1"].delta_points == 0.0
    assert by_rule["SCORE_REPUTATION_V1"].active is False
    assert by_rule["SCORE_URL_LEXICAL_V1"].supporting_evidence_ids == ["ev:calc:url"]


def test_contradictions_agent_attribution_and_no_unsupported_confidence():
    from backend.app.models.schemas import AgentEvidence
    from backend.app.services.stix_service import generate_stix_bundle

    risk = RiskAnalysisAgent()

    # 1. Contradictory signals: lexical/domain heuristics flag phishing while observed VirusTotal & DOM find benign signals
    ev_conflict = {
        "url_analysis": AgentEvidence(evidence_id="ev:c:url", agent_id="url_analysis", agent_name="URL", verdict="SUSPICIOUS", risk_score=0.55, provenance="Observed", raw_metrics={"matched_keywords": ["login"], "tld": "online"}),
        "domain_intel": AgentEvidence(evidence_id="ev:c:dom", agent_id="domain_intel", agent_name="Domain", verdict="SUSPICIOUS", risk_score=0.50, provenance="Inferred", field_provenance={"whois": "Unavailable"}, raw_metrics={"is_squatting": False}),
        "dns_infra": AgentEvidence(evidence_id="ev:c:dns", agent_id="dns_infra", agent_name="DNS", verdict="BENIGN", risk_score=0.05, provenance="Observed", raw_metrics={"dns_resolvable": True, "tls_valid": True}),
        "reputation": AgentEvidence(evidence_id="ev:c:rep", agent_id="reputation", agent_name="Rep", verdict="BENIGN", risk_score=0.0, provenance="Observed", raw_metrics={"virustotal": {"malicious": 0, "total_vendors": 88}}),
        "visual_analysis": AgentEvidence(evidence_id="ev:c:vis", agent_id="visual_analysis", agent_name="Visual", verdict="BENIGN", risk_score=0.02, provenance="Observed", raw_metrics={"has_screenshot": True, "has_credential_form": False, "domain_brand_match": True}),
        "threat_intel": AgentEvidence(evidence_id="ev:c:thr", agent_id="threat_intel", agent_name="Threat", verdict="BENIGN", risk_score=0.20, provenance="Inferred"),
        "episodic_memory": AgentEvidence(evidence_id="ev:c:mem", agent_id="episodic_memory", agent_name="Memory", verdict="BENIGN", risk_score=0.10, provenance="Observed"),
        "debate_verification": AgentEvidence(evidence_id="ev:c:deb", agent_id="debate_verification", agent_name="Debate", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
    }
    rep = risk.build_final_report("conflict-1", "https://portal.example.online/login", "portal.example.online", ev_conflict)
    assert rep.overall_verdict == "INSUFFICIENT_EVIDENCE"
    assert any(c["contradiction_id"] == "CONTRA_LEXICAL_VS_CLEAN_REP" for c in rep.contradictions)
    assert any(c["contradiction_id"] == "CONTRA_LEXICAL_VS_CLEAN_VISUAL" for c in rep.contradictions)

    # Agent role attribution accounts for scored vs context_only vs no_effect
    attr = rep.agent_attribution
    assert attr is not None
    assert any(item["agent_id"] == "url_analysis" for item in attr["affected_score"])
    assert any(item["agent_id"] == "episodic_memory" for item in attr["context_only"])
    assert any(item["agent_id"] == "risk_analysis" for item in attr["context_only"])
    assert any(item["agent_id"] == "debate_verification" for item in attr["no_effect"])

    # 2. All-unavailable sensors never yield BENIGN; triggers INSUFFICIENT_EVIDENCE with 0 affected score
    ev_all_unavail = {
        "url_analysis": AgentEvidence(agent_id="url_analysis", agent_name="URL", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "domain_intel": AgentEvidence(agent_id="domain_intel", agent_name="Domain", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "dns_infra": AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "reputation": AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "visual_analysis": AgentEvidence(agent_id="visual_analysis", agent_name="Visual", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
        "threat_intel": AgentEvidence(agent_id="threat_intel", agent_name="Threat", verdict="UNAVAILABLE", risk_score=0.0, provenance="Unavailable"),
    }
    rep_empty = risk.build_final_report("empty-1", "https://offline.example", "offline.example", ev_all_unavail)
    assert rep_empty.overall_verdict == "INSUFFICIENT_EVIDENCE"
    assert rep_empty.agent_attribution["affected_score"] == []

    # 3. STIX bundle no longer injects unsupported 90/20 confidence percentage
    bundle = generate_stix_bundle("stix-1", "https://example.test", "example.test", "MALICIOUS", 85, [])
    indicators = [obj for obj in bundle["objects"] if obj["type"] == "indicator"]
    assert len(indicators) == 1
    assert "confidence" not in indicators[0]

@pytest.mark.asyncio
async def test_browser_capture_disabled_by_default_and_ssrf_guarded(monkeypatch, tmp_path):
    from backend.app.config import settings
    from backend.app.services.browser_service import BrowserVisualService, validate_outbound_browser_target

    svc = BrowserVisualService()
    svc.screenshots_dir = str(tmp_path)

    # 1. Default flags keep Playwright completely disabled without disk artifacts
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", False)
    res_disabled = await svc.capture_page_and_dom("https://example.test", "safe_id_1")
    assert res_disabled["data_uri"] == ""
    assert res_disabled["dom_data"]["load_status"] == "DISABLED"
    assert res_disabled["dom_data"]["error_code"] == "BROWSER_CAPTURE_DISABLED"
    assert list(tmp_path.iterdir()) == []

    # 2. ENABLE_PLAYWRIGHT=True without isolated sandbox flag still blocks browser launch
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", True)
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", False)
    res_unisolated = await svc.capture_page_and_dom("https://example.test", "safe_id_2")
    assert res_unisolated["dom_data"]["load_status"] == "DISABLED"

    # 3. Even when both flags are enabled, scheme & SSRF IP guards block unsafe targets before launch
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", True)
    for bad_url in [
        "file:///etc/passwd",
        "http://127.0.0.1:8000/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://localhost/admin",
    ]:
        res_blocked = await svc.capture_page_and_dom(bad_url, "blocked_id")
        assert res_blocked["dom_data"]["load_status"] == "BLOCKED"
        assert res_blocked["dom_data"]["error_code"] == "OUTBOUND_POLICY_BLOCKED"

    # 4. DNS resolving to RFC1918 private address is blocked
    import socket
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", 0))])
    allowed, reason, _ = validate_outbound_browser_target("https://internal.corp.example")
    assert allowed is False
    assert "10.0.0.5" in reason


@pytest.mark.asyncio
async def test_evidence_contract_and_fixture_replay_traceability(monkeypatch):
    import socket
    from datetime import datetime
    from backend.app.agents.base import BaseAgent
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.config import settings

    # 1. Completed & partial evidence metadata from agents
    url_ev = await UrlAnalysisAgent().run(
        "http://sbi-kyc-update.xyz/verify",
        "sbi-kyc-update.xyz",
        {"investigation_id": "inv-contract-1"},
    )
    assert url_ev.evidence_id == "ev:inv-contract-1:url_analysis"
    assert url_ev.agent_id == "url_analysis"
    assert url_ev.source == "sensor:url_lexical_analyzer"
    assert url_ev.status == "completed"
    assert url_ev.provenance == "Observed"
    datetime.fromisoformat(url_ev.collected_at)

    monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", "")
    rep_ev = await ReputationAgent().run(
        "http://sbi-kyc-update.xyz/verify",
        "sbi-kyc-update.xyz",
        {"investigation_id": "inv-contract-1"},
    )
    assert rep_ev.evidence_id == "ev:inv-contract-1:reputation"
    assert rep_ev.status == "partial"
    assert rep_ev.provenance == "Unavailable"
    assert rep_ev.source == "unavailable:reputation"

    # 2. Fixture & replay provenance traceability
    fix_ev = await UrlAnalysisAgent().run(
        "http://sbi-kyc-update.xyz/verify",
        "sbi-kyc-update.xyz",
        {"investigation_id": "inv-fix-1", "fixture_source": "phish_bench_v1#case3"},
    )
    assert fix_ev.source_ref == "fixture:phish_bench_v1#case3"
    assert fix_ev.source == "fixture:phish_bench_v1#case3/url_analysis"

    rep_demo = await ReputationAgent().run(
        "http://sbi-kyc-update.xyz/verify",
        "sbi-kyc-update.xyz",
        {"investigation_id": "inv-demo-1", "demo_mode": True},
    )
    assert rep_demo.provenance == "Simulated"
    assert rep_demo.source_ref == "fixture:demo_mode/reputation"
    assert rep_demo.source == "fixture:demo_mode/reputation"

    # 3. Timeout and exception status mapping in BaseAgent.run
    class TimeoutAgent(BaseAgent):
        def __init__(self):
            super().__init__("dummy_timeout", "Dummy Timeout Agent")

        async def analyze(self, target_url, domain, context):
            raise asyncio.TimeoutError("sensor deadline")

    class ErrorAgent(BaseAgent):
        def __init__(self):
            super().__init__("dummy_error", "Dummy Error Agent")

        async def analyze(self, target_url, domain, context):
            raise RuntimeError("boom")

    t_ev = await TimeoutAgent().run("https://example.test", "example.test", {"investigation_id": "inv-err"})
    assert t_ev.evidence_id == "ev:inv-err:dummy_timeout"
    assert t_ev.status == "timed_out"
    assert t_ev.provenance == "Unavailable"
    assert t_ev.verdict == "UNAVAILABLE"

    e_ev = await ErrorAgent().run("https://example.test", "example.test", {"investigation_id": "inv-err"})
    assert e_ev.evidence_id == "ev:inv-err:dummy_error"
    assert e_ev.status == "failed"
    assert e_ev.provenance == "Unavailable"
    assert e_ev.verdict == "UNAVAILABLE"

    # 4. Orchestrator end-to-end replay investigation embeds traceable contract in report
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )
    report = await orchestrator.run(
        InvestigationRequest(
            url="http://sbi-kyc-update.xyz/verify",
            demo_mode=False,
            replay_source="india_cti_replay_2026#sample-7",
        )
    )
    assert report.agent_evidence["url_analysis"].evidence_id == f"ev:{report.id}:url_analysis"
    assert report.agent_evidence["url_analysis"].source_ref == "replay:india_cti_replay_2026#sample-7"
    assert report.agent_evidence["url_analysis"].source == "replay:india_cti_replay_2026#sample-7/url_analysis"
    assert report.decision_matrix["weights_breakdown"][3]["evidence_id"] == f"ev:{report.id}:url_analysis"
    assert report.decision_matrix["weights_breakdown"][3]["source_ref"] == "replay:india_cti_replay_2026#sample-7"
    assert report.agent_findings["4"]["evidence_id"] == f"ev:{report.id}:url_analysis"

    # 5. Structured summary fields across every agent & failure/timeout state
    assert t_ev.structured_summary is not None
    assert t_ev.structured_summary.linked_evidence_ids == ["ev:inv-err:dummy_timeout"]
    assert "timed out" in t_ev.structured_summary.risk_implication.lower()
    assert any("timed_out" in item for item in t_ev.structured_summary.could_not_verify)

    assert e_ev.structured_summary is not None
    assert e_ev.structured_summary.linked_evidence_ids == ["ev:inv-err:dummy_error"]
    assert "failed" in e_ev.structured_summary.risk_implication.lower()

    expected_agents = {
        "url_analysis", "domain_intel", "reputation", "dns_infra",
        "threat_intel", "visual_analysis", "episodic_memory",
        "debate_verification", "risk_analysis",
    }
    assert set(report.agent_evidence.keys()) == expected_agents
    for agent_key, ev in report.agent_evidence.items():
        assert ev.summary
        s = ev.structured_summary
        assert s is not None
        assert s.checked
        assert s.tool_or_source
        assert s.found
        assert ev.evidence_id in s.linked_evidence_ids
        assert s.risk_implication
        assert isinstance(s.could_not_verify, list)

    # Downstream agents link upstream evidence IDs
    url_ev_id = f"ev:{report.id}:url_analysis"
    for downstream in ("episodic_memory", "debate_verification", "risk_analysis"):
        assert url_ev_id in report.agent_evidence[downstream].structured_summary.linked_evidence_ids

    assert report.agent_findings["4"]["structured_summary"]["checked"]
    assert url_ev_id in report.agent_findings["4"]["structured_summary"]["linked_evidence_ids"]


@pytest.mark.asyncio
async def test_concurrency_limit_tool_and_investigation_deadlines(monkeypatch):
    import socket
    from backend.app.config import settings
    from backend.app.models.schemas import AgentEvidence, InvestigationRequest
    from backend.app.orchestrator.graph import InvestigationOrchestrator

    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    # 1. Shared semaphore bounds concurrent wave-1 execution to max_concurrent_workers=2 while overlapping (>1)
    orch1 = InvestigationOrchestrator()
    for agent_obj in (orch1.url_agent, orch1.domain_agent, orch1.reputation_agent, orch1.dns_agent, orch1.threat_intel_agent, orch1.visual_agent):
        orig_analyze = agent_obj.analyze

        async def _slow_analyze(u, d, ctx, _orig=orig_analyze):
            await asyncio.sleep(0.06)
            return await _orig(u, d, ctx)

        monkeypatch.setattr(agent_obj, "analyze", _slow_analyze)

    rep_bounded = await orch1.run(
        InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False),
        max_concurrent_workers=2,
        tool_timeout_seconds=2.0,
        investigation_timeout_seconds=10.0,
    )
    plan1 = rep_bounded.telemetry["execution_plan"]
    assert plan1["worker_limit"] == 2
    assert plan1["max_concurrent_observed"] == 2
    assert plan1["investigation_timed_out"] is False

    # 2. Per-tool deadline & worker exception preserve fast worker evidence cleanly with zero weight on failed/timed-out tools
    orch2 = InvestigationOrchestrator()

    async def _timeout_rep(u, d, ctx):
        await asyncio.sleep(0.6)
        return AgentEvidence(agent_id="reputation", agent_name="Rep", verdict="BENIGN")

    async def _failing_domain(u, d, ctx):
        raise RuntimeError("synthetic whois failure")

    monkeypatch.setattr(orch2.reputation_agent, "analyze", _timeout_rep)
    monkeypatch.setattr(orch2.domain_agent, "analyze", _failing_domain)

    rep_partial = await orch2.run(
        InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False),
        max_concurrent_workers=4,
        tool_timeout_seconds=0.08,
        investigation_timeout_seconds=5.0,
    )
    assert rep_partial.agent_evidence["reputation"].status == "timed_out"
    assert rep_partial.agent_evidence["domain_intel"].status == "failed"
    assert rep_partial.agent_evidence["url_analysis"].status == "completed"
    by_rule = {c.rule_id: c for c in rep_partial.score_explanation.contributions}
    assert by_rule["SCORE_REPUTATION_V1"].delta_points == 0.0
    assert by_rule["SCORE_DOMAIN_INTEL_V1"].delta_points == 0.0

    # 3. Per-investigation deadline preserves completed wave-1 results and marks unfinished workers timed_out
    orch3 = InvestigationOrchestrator()
    streamed = []

    async def _capture_ev(ev):
        streamed.append(ev)

    async def _hang_dns(u, d, ctx):
        await asyncio.sleep(0.8)
        return AgentEvidence(agent_id="dns_infra", agent_name="DNS", verdict="BENIGN")

    monkeypatch.setattr(orch3.dns_agent, "analyze", _hang_dns)

    rep_deadline = await orch3.run(
        InvestigationRequest(url="https://neutral-timeout-check.example/login", demo_mode=False),
        status_callback=_capture_ev,
        max_concurrent_workers=4,
        tool_timeout_seconds=2.0,
        investigation_timeout_seconds=0.14,
    )
    assert rep_deadline.telemetry["execution_plan"]["investigation_timed_out"] is True
    assert rep_deadline.agent_evidence["url_analysis"].status == "completed"
    assert rep_deadline.agent_evidence["dns_infra"].status == "timed_out"
    assert rep_deadline.agent_evidence["episodic_memory"].status == "timed_out"
    assert any(e.get("event_type") == "investigation_timed_out" for e in streamed)
    assert rep_deadline.overall_verdict == "INSUFFICIENT_EVIDENCE"


@pytest.mark.asyncio
async def test_concurrency_benchmark_overlap_speedup_and_single_model_call(monkeypatch):
    import socket
    from backend.app.benchmarks.concurrency_eval import run_concurrency_benchmark
    from backend.app.config import settings
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import InvestigationOrchestrator
    from backend.app.services.model_gateway import model_gateway

    summary = await run_concurrency_benchmark(iterations=4)
    comp = summary["comparison"]
    assert comp["overlap_verified"] is True
    assert comp["concurrent_faster_p50"] is True
    assert comp["verdicts_identical"] is True
    assert comp["scores_identical"] is True
    assert summary["concurrent"]["exact_once_per_worker"] is True
    assert summary["sequential"]["exact_once_per_worker"] is True
    assert summary["concurrent"]["max_model_calls_per_run"] == 1
    assert summary["timeout_behavior"]["reputation_status"] == "timed_out"
    assert summary["timeout_behavior"]["investigation_timed_out"] is False
    assert len(summary["timeout_behavior"]["completed_wave1_agents"]) == 5

    # Verify full orchestrator pipeline invokes primary LLM at most once & skips redundant tool suite
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    llm_calls = {"gemini": 0, "local": 0, "tool_suite": 0}

    async def _fake_gemini(url, domain, ev_map):
        llm_calls["gemini"] += 1
        return {
            "overall_verdict": "MALICIOUS",
            "risk_score": 88,
            "summary": "Single Gemini advisory synthesis for Phase 4 test.",
            "key_iocs": ["sbi-kyc-update.xyz"],
        }, None

    async def _fake_local(url, domain, ev_map):
        llm_calls["local"] += 1
        return None, "Should not fall back when Gemini succeeded"

    async def _fail_if_tool_suite(*args, **kwargs):
        llm_calls["tool_suite"] += 1
        return {}

    prev_mode = model_gateway.mode
    model_gateway.mode = "auto"
    monkeypatch.setattr(model_gateway, "_call_gemini", _fake_gemini)
    monkeypatch.setattr(model_gateway, "_call_local_llm", _fake_local)
    monkeypatch.setattr(model_gateway, "execute_tool_calling_verification", _fail_if_tool_suite)
    try:
        report = await InvestigationOrchestrator().run(
            InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False)
        )
    finally:
        model_gateway.mode = prev_mode


@pytest.mark.asyncio
async def test_live_internet_tools_rdap_doh_http_and_browser_network_requests(monkeypatch, tmp_path):
    import httpx
    import socket
    import sys
    import types
    from backend.app.config import settings
    from backend.app.services.browser_worker import run_worker_capture

    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", True)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    class _FakeSocket:
        def settimeout(self, t): pass
        def connect_ex(self, addr): return 0 if int(addr[1]) == 443 else 1
        def close(self): pass

    monkeypatch.setattr(socket, "socket", lambda *a, **kw: _FakeSocket())
    monkeypatch.setattr(socket, "create_connection", lambda *a, **kw: (_ for _ in ()).throw(OSError("skip real tls")))

    class _MockResp:
        def __init__(self, status_code, json_data=None, text="", headers=None):
            self.status_code = status_code
            self._json = json_data
            self.text = text
            self.headers = headers or {}

        def json(self):
            return self._json

    class _MockAsyncClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False

        async def get(self, url, headers=None):
            if "rdap.org/domain/" in url:
                return _MockResp(200, {
                    "events": [{"eventAction": "registration", "eventDate": "2010-05-01T00:00:00Z"}],
                    "entities": [{"roles": ["registrar"], "vcardArray": ["vcard", [["fn", {}, "text", "Example Registrar LLC"]]]}],
                    "country": "US",
                })
            if "dns.google/resolve" in url and "type=A" in url:
                return _MockResp(200, {"Answer": [{"TTL": 300}]})
            if "dns.google/resolve" in url and "type=MX" in url:
                return _MockResp(200, {"Answer": [{"data": "10 mx.public-portal.example."}]})
            if "dns.google/resolve" in url and "type=NS" in url:
                return _MockResp(200, {"Answer": [{"data": "ns1.public-portal.example."}]})
            if "rdap.org/ip/" in url:
                return _MockResp(200, {"name": "EXAMPLE-NET", "country": "US"})
            if url == "https://public-portal.example/start":
                return _MockResp(302, headers={"location": "https://public-portal.example/final"})
            if url == "https://public-portal.example/final":
                return _MockResp(
                    200,
                    text="<html><script src='https://cdn.other.example/app.js'></script></html>",
                    headers={"server": "nginx", "content-type": "text/html"},
                )
            return _MockResp(404, {})

    monkeypatch.setattr(httpx, "AsyncClient", _MockAsyncClient)

    dom_ev = await DomainIntelAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dom_ev.field_provenance["whois"] == "Observed"
    assert dom_ev.raw_metrics["registrar"] == "Example Registrar LLC"
    assert dom_ev.raw_metrics["domain_age_days"] > 365

    dns_ev = await DnsInfrastructureAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dns_ev.field_provenance["asn_geoip"] == "Observed"
    assert dns_ev.field_provenance["mx_ttl_ns"] == "Observed"
    assert dns_ev.field_provenance["http_redirects"] == "Observed"
    assert dns_ev.raw_metrics["asn"] == "EXAMPLE-NET"
    assert dns_ev.raw_metrics["hosting_country"] == "US"
    assert dns_ev.raw_metrics["has_mx_records"] is True
    assert dns_ev.raw_metrics["dns_ttl"] == 300
    assert dns_ev.raw_metrics["nameservers"] == ["ns1.public-portal.example"]
    assert dns_ev.raw_metrics["http_probe"]["redirect_hops"] == 1
    assert dns_ev.raw_metrics["http_probe"]["final_url"] == "https://public-portal.example/final"

    # Verify browser_worker collects real-time network_requests & redirect chain cleanly
    listeners = {}

    class _FakeRequest:
        def __init__(self, url, method="GET", resource_type="document", redirected_from=None):
            self.url = url
            self.method = method
            self.resource_type = resource_type
            self.redirected_from = redirected_from

    class _FakeResp:
        def __init__(self, url, status, req):
            self.url = url
            self.status = status
            self.request = req

    class _FakeNetPage:
        url = "https://public-portal.example/final"

        def set_default_timeout(self, ms): pass
        def on(self, ev, fn): listeners[ev] = fn
        async def route(self, pattern, handler): pass

        async def goto(self, url, **kw):
            r1 = _FakeRequest("https://public-portal.example/start", "GET", "document")
            r2 = _FakeRequest("https://public-portal.example/final", "GET", "document", redirected_from=r1)
            api_req = _FakeRequest("https://api.partner.example/v1/session", "POST", "xhr")
            listeners["request"](r1)
            listeners["request"](r2)
            listeners["request"](api_req)
            listeners["response"](_FakeResp("https://public-portal.example/final", 200, r2))
            listeners["response"](_FakeResp("https://api.partner.example/v1/session", 200, api_req))
            return _FakeResp("https://public-portal.example/final", 200, r2)

        async def wait_for_load_state(self, *a, **kw): pass
        async def wait_for_timeout(self, ms): pass
        async def title(self): return "Public Portal"
        async def query_selector_all(self, sel): return []
        async def query_selector(self, sel): return None
        async def screenshot(self, path, **kw):
            with open(path, "wb") as f:
                f.write(b"\x89PNG\r\n")

    class _FakeNetContext:
        async def new_page(self): return _FakeNetPage()
        async def close(self): pass

    class _FakeNetBrowser:
        async def new_context(self, **kw): return _FakeNetContext()
        async def close(self): pass

    class _FakeNetPlaywrightCM:
        async def __aenter__(self):
            class _P:
                class chromium:
                    @staticmethod
                    async def launch(**kw): return _FakeNetBrowser()
            return _P()
        async def __aexit__(self, *args): return False

    fake_pw_mod = types.ModuleType("playwright.async_api")
    fake_pw_mod.async_playwright = lambda: _FakeNetPlaywrightCM()
    monkeypatch.setitem(sys.modules, "playwright", types.ModuleType("playwright"))
    monkeypatch.setitem(sys.modules, "playwright.async_api", fake_pw_mod)

    out_png = str(tmp_path / "net.png")
    w_res = await run_worker_capture("https://public-portal.example/start", out_png)
    dom = w_res["dom_data"]
    assert dom["load_status"] == "SUCCESS"
    assert dom["http_status"] == 200
    assert dom["api_calls_count"] == 1
    assert "api.partner.example" in dom["third_party_domains"]
    assert len(dom["redirect_chain"]) == 2
    assert len(dom["network_requests"]) == 3

    assert llm_calls["gemini"] == 1
    assert llm_calls["local"] == 0
    assert llm_calls["tool_suite"] == 0
    assert report.gateway_summary is not None
    assert report.gateway_summary.status == "completed"
    assert report.gateway_summary.actual_provider == "gemini"
    assert report.gateway_summary.affects_verdict is False
    assert report.telemetry["execution_plan"]["model_call_count"] == 1
    assert report.agent_evidence["debate_verification"].provenance == "Inferred"


@pytest.mark.asyncio
async def test_gateway_degraded_fallback_and_unavailable_contract(monkeypatch):
    import socket
    from backend.app.config import settings
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import InvestigationOrchestrator
    from backend.app.services.model_gateway import model_gateway

    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    prev_mode = model_gateway.mode
    model_gateway.mode = "auto"

    async def _failing_gemini(url, domain, ev_map):
        return None, "Gemini HTTP 429 quota exceeded"

    async def _succeeding_local(url, domain, ev_map):
        return {
            "overall_verdict": "BENIGN",
            "risk_score": 5,
            "summary": "Local fallback advisory contradicts rule scorer to prove affects_verdict=False.",
            "key_iocs": [],
        }, None

    monkeypatch.setattr(model_gateway, "_call_gemini", _failing_gemini)
    monkeypatch.setattr(model_gateway, "_call_local_llm", _succeeding_local)
    try:
        rep_degraded = await InvestigationOrchestrator().run(
            InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False)
        )

        async def _failing_local(url, domain, ev_map):
            return None, "Local Ollama connection refused"

        monkeypatch.setattr(model_gateway, "_call_local_llm", _failing_local)
        rep_unavail = await InvestigationOrchestrator().run(
            InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False)
        )
    finally:
        model_gateway.mode = prev_mode


@pytest.mark.asyncio
async def test_live_internet_tools_rdap_doh_http_and_browser_network_requests(monkeypatch, tmp_path):
    import httpx
    import socket
    import sys
    import types
    from backend.app.config import settings
    from backend.app.services.browser_worker import run_worker_capture

    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", True)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    class _FakeSocket:
        def settimeout(self, t): pass
        def connect_ex(self, addr): return 0 if int(addr[1]) == 443 else 1
        def close(self): pass

    monkeypatch.setattr(socket, "socket", lambda *a, **kw: _FakeSocket())
    monkeypatch.setattr(socket, "create_connection", lambda *a, **kw: (_ for _ in ()).throw(OSError("skip real tls")))

    class _MockResp:
        def __init__(self, status_code, json_data=None, text="", headers=None):
            self.status_code = status_code
            self._json = json_data
            self.text = text
            self.headers = headers or {}

        def json(self):
            return self._json

    class _MockAsyncClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False

        async def get(self, url, headers=None):
            if "rdap.org/domain/" in url:
                return _MockResp(200, {
                    "events": [{"eventAction": "registration", "eventDate": "2010-05-01T00:00:00Z"}],
                    "entities": [{"roles": ["registrar"], "vcardArray": ["vcard", [["fn", {}, "text", "Example Registrar LLC"]]]}],
                    "country": "US",
                })
            if "dns.google/resolve" in url and "type=A" in url:
                return _MockResp(200, {"Answer": [{"TTL": 300}]})
            if "dns.google/resolve" in url and "type=MX" in url:
                return _MockResp(200, {"Answer": [{"data": "10 mx.public-portal.example."}]})
            if "dns.google/resolve" in url and "type=NS" in url:
                return _MockResp(200, {"Answer": [{"data": "ns1.public-portal.example."}]})
            if "rdap.org/ip/" in url:
                return _MockResp(200, {"name": "EXAMPLE-NET", "country": "US"})
            if url == "https://public-portal.example/start":
                return _MockResp(302, headers={"location": "https://public-portal.example/final"})
            if url == "https://public-portal.example/final":
                return _MockResp(
                    200,
                    text="<html><script src='https://cdn.other.example/app.js'></script></html>",
                    headers={"server": "nginx", "content-type": "text/html"},
                )
            return _MockResp(404, {})

    monkeypatch.setattr(httpx, "AsyncClient", _MockAsyncClient)

    dom_ev = await DomainIntelAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dom_ev.field_provenance["whois"] == "Observed"
    assert dom_ev.raw_metrics["registrar"] == "Example Registrar LLC"
    assert dom_ev.raw_metrics["domain_age_days"] > 365

    dns_ev = await DnsInfrastructureAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dns_ev.field_provenance["asn_geoip"] == "Observed"
    assert dns_ev.field_provenance["mx_ttl_ns"] == "Observed"
    assert dns_ev.field_provenance["http_redirects"] == "Observed"
    assert dns_ev.raw_metrics["asn"] == "EXAMPLE-NET"
    assert dns_ev.raw_metrics["hosting_country"] == "US"
    assert dns_ev.raw_metrics["has_mx_records"] is True
    assert dns_ev.raw_metrics["dns_ttl"] == 300
    assert dns_ev.raw_metrics["nameservers"] == ["ns1.public-portal.example"]
    assert dns_ev.raw_metrics["http_probe"]["redirect_hops"] == 1
    assert dns_ev.raw_metrics["http_probe"]["final_url"] == "https://public-portal.example/final"

    # Verify browser_worker collects real-time network_requests & redirect chain cleanly
    listeners = {}

    class _FakeRequest:
        def __init__(self, url, method="GET", resource_type="document", redirected_from=None):
            self.url = url
            self.method = method
            self.resource_type = resource_type
            self.redirected_from = redirected_from

    class _FakeResp:
        def __init__(self, url, status, req):
            self.url = url
            self.status = status
            self.request = req

    class _FakeNetPage:
        url = "https://public-portal.example/final"

        def set_default_timeout(self, ms): pass
        def on(self, ev, fn): listeners[ev] = fn
        async def route(self, pattern, handler): pass

        async def goto(self, url, **kw):
            r1 = _FakeRequest("https://public-portal.example/start", "GET", "document")
            r2 = _FakeRequest("https://public-portal.example/final", "GET", "document", redirected_from=r1)
            api_req = _FakeRequest("https://api.partner.example/v1/session", "POST", "xhr")
            listeners["request"](r1)
            listeners["request"](r2)
            listeners["request"](api_req)
            listeners["response"](_FakeResp("https://public-portal.example/final", 200, r2))
            listeners["response"](_FakeResp("https://api.partner.example/v1/session", 200, api_req))
            return _FakeResp("https://public-portal.example/final", 200, r2)

        async def wait_for_load_state(self, *a, **kw): pass
        async def wait_for_timeout(self, ms): pass
        async def title(self): return "Public Portal"
        async def query_selector_all(self, sel): return []
        async def query_selector(self, sel): return None
        async def screenshot(self, path, **kw):
            with open(path, "wb") as f:
                f.write(b"\x89PNG\r\n")

    class _FakeNetContext:
        async def new_page(self): return _FakeNetPage()
        async def close(self): pass

    class _FakeNetBrowser:
        async def new_context(self, **kw): return _FakeNetContext()
        async def close(self): pass

    class _FakeNetPlaywrightCM:
        async def __aenter__(self):
            class _P:
                class chromium:
                    @staticmethod
                    async def launch(**kw): return _FakeNetBrowser()
            return _P()
        async def __aexit__(self, *args): return False

    fake_pw_mod = types.ModuleType("playwright.async_api")
    fake_pw_mod.async_playwright = lambda: _FakeNetPlaywrightCM()
    monkeypatch.setitem(sys.modules, "playwright", types.ModuleType("playwright"))
    monkeypatch.setitem(sys.modules, "playwright.async_api", fake_pw_mod)

    out_png = str(tmp_path / "net.png")
    w_res = await run_worker_capture("https://public-portal.example/start", out_png)
    dom = w_res["dom_data"]
    assert dom["load_status"] == "SUCCESS"
    assert dom["http_status"] == 200
    assert dom["api_calls_count"] == 1
    assert "api.partner.example" in dom["third_party_domains"]
    assert len(dom["redirect_chain"]) == 2
    assert len(dom["network_requests"]) == 3

    gw_deg = rep_degraded.gateway_summary
    assert gw_deg is not None
    assert gw_deg.status == "degraded"
    assert gw_deg.selected_provider == "gemini"
    assert gw_deg.actual_provider == "local_llm"
    assert gw_deg.fallback_outcome == "fell_back_to_local_llm"
    assert "Gemini HTTP 429 quota exceeded" in (gw_deg.failure_reason or "")
    assert gw_deg.affects_verdict is False
    assert gw_deg.advisory_verdict == "BENIGN"
    assert gw_deg.advisory_risk_score == 5

    gw_un = rep_unavail.gateway_summary
    assert gw_un is not None
    assert gw_un.status == "unavailable"
    assert gw_un.actual_provider == "none"
    assert gw_un.fallback_outcome == "no_provider_succeeded"
    assert "Gemini HTTP 429 quota exceeded" in (gw_un.failure_reason or "")
    assert "Local Ollama connection refused" in (gw_un.failure_reason or "")
    assert gw_un.outputs_provided == []
    assert gw_un.affects_verdict is False

    # Degraded advisory (saying BENIGN/5) never alters the deterministic verdict/score
    assert rep_degraded.overall_verdict == rep_unavail.overall_verdict
    assert rep_degraded.risk_score == rep_unavail.risk_score


@pytest.mark.asyncio
async def test_concurrent_investigations_state_isolation_and_cancellation(monkeypatch):
    import socket
    from backend.app.config import settings
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import InvestigationOrchestrator
    from backend.app.services.browser_service import browser_service
    from backend.app.services.model_gateway import model_gateway

    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    async def _domain_scoped_browser(url: str, inv_id: str):
        if "sbi-kyc-update.xyz" in url:
            await asyncio.sleep(0.03)
            return {
                "data_uri": "",
                "dom_data": {
                    "load_status": "FIXTURE",
                    "title": "SBI KYC Urgent Verification",
                    "has_login_form": True,
                    "password_fields": 1,
                    "marker_id": inv_id,
                },
            }
        await asyncio.sleep(0.01)
        return {
            "data_uri": "",
            "dom_data": {
                "load_status": "FIXTURE",
                "title": "Clean Documentation Portal",
                "has_login_form": False,
                "password_fields": 0,
                "marker_id": inv_id,
            },
        }

    monkeypatch.setattr(browser_service, "capture_page_and_dom", _domain_scoped_browser)
    prev_mode = model_gateway.mode
    model_gateway.mode = "heuristic"
    try:
        # 1. Two concurrent investigations remain strictly state-isolated
        orch = InvestigationOrchestrator()
        rep_a, rep_b = await asyncio.gather(
            orch.run(InvestigationRequest(url="http://sbi-kyc-update.xyz/login", demo_mode=False)),
            orch.run(InvestigationRequest(url="https://clean-docs.example/guide", demo_mode=False)),
        )
        assert rep_a.id != rep_b.id
        assert rep_a.domain == "sbi-kyc-update.xyz"
        assert rep_b.domain == "clean-docs.example"
        assert rep_a.dom_data["marker_id"] == rep_a.id
        assert rep_b.dom_data["marker_id"] == rep_b.id
        assert rep_a.dom_data["has_login_form"] is True
        assert rep_b.dom_data["has_login_form"] is False
        assert rep_a.telemetry["investigation_id"] == rep_a.id
        assert rep_b.telemetry["investigation_id"] == rep_b.id
        assert rep_a.risk_score > rep_b.risk_score

        # 2. Cancelling one running investigation does not corrupt or cancel its sibling
        async def _slow_for_cancel(url: str, inv_id: str):
            if "cancel-target.example" in url:
                await asyncio.sleep(2.0)
            return await _domain_scoped_browser(url, inv_id)

        monkeypatch.setattr(browser_service, "capture_page_and_dom", _slow_for_cancel)
        task_cancel = asyncio.create_task(
            orch.run(InvestigationRequest(url="https://cancel-target.example/slow", demo_mode=False))
        )
        task_keep = asyncio.create_task(
            orch.run(InvestigationRequest(url="http://sbi-kyc-update.xyz/login", demo_mode=False))
        )
        await asyncio.sleep(0.05)
        task_cancel.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task_cancel

        rep_kept = await task_keep
        assert rep_kept.domain == "sbi-kyc-update.xyz"
        assert rep_kept.dom_data["marker_id"] == rep_kept.id
        assert set(rep_kept.agent_evidence.keys()) == {
            "url_analysis",
            "domain_intel",
            "reputation",
            "dns_infra",
            "threat_intel",
            "visual_analysis",
            "episodic_memory",
            "debate_verification",
            "risk_analysis",
        }
    finally:
        model_gateway.mode = prev_mode


@pytest.mark.asyncio
async def test_browser_streaming_replay_fixture_timeout_and_cleanup(monkeypatch, tmp_path):
    import socket
    from backend.app.config import settings
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import InvestigationOrchestrator
    from backend.app.services.browser_service import BrowserVisualService, browser_service
    from backend.app.services.model_gateway import model_gateway

    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    sample_png_uri = (
        "data:image/png;base64,"
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    )

    # 1. Replay frame streams capture_preview_uri, captured_at, evidence_id, and cites capture in visual_analysis
    events_replay = []

    async def _cap_events(ev):
        events_replay.append(ev)

    prev_mode = model_gateway.mode
    model_gateway.mode = "heuristic"
    try:
        rep_replay = await InvestigationOrchestrator().run(
            InvestigationRequest(
                url="http://sbi-kyc-update.xyz/verify",
                demo_mode=False,
                replay_source="replay_bench_v1#frame_01",
            ),
            status_callback=_cap_events,
            replay_frame={
                "source_ref": "replay:replay_bench_v1#frame_01",
                "data_uri": sample_png_uri,
                "dom_data": {
                    "title": "SBI KYC Update Portal",
                    "has_login_fields": True,
                    "inputs": [{"type": "password", "name": "mpin"}],
                    "captured_at": "2026-12-01T10:00:00+00:00",
                },
            },
        )
    finally:
        model_gateway.mode = prev_mode

    cap_started = [e for e in events_replay if e.get("tool") == "playwright_browser_capture" and e.get("event_type") == "tool_started"]
    cap_done = [e for e in events_replay if e.get("tool") == "playwright_browser_capture" and e.get("event_type") == "tool_completed"]
    assert len(cap_started) == 1
    assert len(cap_done) == 1
    ev_id = f"ev:{rep_replay.id}:visual_analysis"
    assert cap_done[0]["evidence_id"] == ev_id
    assert cap_done[0]["payload"]["capture_mode"] == "replay"
    assert cap_done[0]["payload"]["load_status"] == "REPLAY"
    assert cap_done[0]["payload"]["captured_at"] == "2026-12-01T10:00:00+00:00"
    assert cap_done[0]["payload"]["capture_preview_uri"] == sample_png_uri

    vis_ev = rep_replay.agent_evidence["visual_analysis"]
    assert vis_ev.evidence_id == ev_id
    assert vis_ev.provenance == "Observed"
    assert vis_ev.raw_metrics["capture_mode"] == "replay"
    assert vis_ev.raw_metrics["has_screenshot"] is True

    # 2. Capture timeout produces honest missing-evidence state via stream
    events_to = []

    async def _cap_to(ev):
        events_to.append(ev)

    async def _slow_browser(url, inv_id):
        await asyncio.sleep(0.6)
        return {"data_uri": "", "dom_data": {}}

    class _FakeFastSocket:
        def settimeout(self, t): pass
        def connect_ex(self, addr): return 1
        def close(self): pass

    monkeypatch.setattr(socket, "socket", lambda *a, **kw: _FakeFastSocket())
    monkeypatch.setattr(browser_service, "capture_page_and_dom", _slow_browser)
    rep_to = await InvestigationOrchestrator().run(
        InvestigationRequest(url="https://clean-docs.example/guide", demo_mode=False),
        status_callback=_cap_to,
        tool_timeout_seconds=0.25,
        investigation_timeout_seconds=5.0,
    )
    cap_failed = [e for e in events_to if e.get("tool") == "playwright_browser_capture" and e.get("event_type") == "tool_failed"]
    assert len(cap_failed) == 1
    assert cap_failed[0]["status"] == "timeout"
    assert cap_failed[0]["payload"]["load_status"] == "TIMEOUT"
    assert rep_to.dom_data["load_status"] == "TIMEOUT"
    assert rep_to.agent_evidence["visual_analysis"].provenance == "Unavailable"

    # 3. Verify Playwright failure cleanup closes context & browser and removes partial output file
    svc = BrowserVisualService()
    svc.screenshots_dir = str(tmp_path)
    orphan_file = tmp_path / "cleanup_case.png"
    orphan_file.write_bytes(b"partial-png")

    closed = {"context": False, "browser": False}

    class _FakePage:
        def set_default_timeout(self, ms): pass
        async def route(self, pattern, handler): pass
        async def goto(self, url, **kw):
            raise RuntimeError("ERR_CONNECTION_REFUSED")

    class _FakeContext:
        async def new_page(self): return _FakePage()
        async def close(self): closed["context"] = True

    class _FakeBrowser:
        async def new_context(self, **kw): return _FakeContext()
        async def close(self): closed["browser"] = True

    class _FakePlaywrightCM:
        async def __aenter__(self):
            class _P:
                class chromium:
                    @staticmethod
                    async def launch(**kw): return _FakeBrowser()
            return _P()
        async def __aexit__(self, *args): return False

    import sys, types
    fake_pw_mod = types.ModuleType("playwright.async_api")
    fake_pw_mod.async_playwright = lambda: _FakePlaywrightCM()
    monkeypatch.setitem(sys.modules, "playwright", types.ModuleType("playwright"))
    monkeypatch.setitem(sys.modules, "playwright.async_api", fake_pw_mod)
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", True)
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", True)

    res_fail = await svc.capture_page_and_dom("https://public-fail.example", "cleanup_case")
    assert res_fail["dom_data"]["load_status"] == "FAILED"
    assert res_fail["dom_data"]["capture_mode"] == "failed"
    assert res_fail["dom_data"]["error_code"] == "ERR_CONNECTION_REFUSED"
    assert closed["context"] is True
    assert closed["browser"] is True
    assert not orphan_file.exists()


@pytest.mark.asyncio
async def test_live_internet_tools_rdap_doh_http_and_browser_network_requests(monkeypatch, tmp_path):
    import httpx
    import socket
    import sys
    import types
    from backend.app.config import settings
    from backend.app.services.browser_worker import run_worker_capture

    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", True)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    class _FakeSocket:
        def settimeout(self, t): pass
        def connect_ex(self, addr): return 0 if int(addr[1]) == 443 else 1
        def close(self): pass

    monkeypatch.setattr(socket, "socket", lambda *a, **kw: _FakeSocket())
    monkeypatch.setattr(socket, "create_connection", lambda *a, **kw: (_ for _ in ()).throw(OSError("skip real tls")))

    class _MockResp:
        def __init__(self, status_code, json_data=None, text="", headers=None):
            self.status_code = status_code
            self._json = json_data
            self.text = text
            self.headers = headers or {}

        def json(self):
            return self._json

    class _MockAsyncClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False

        async def get(self, url, headers=None):
            if "rdap.org/domain/" in url:
                return _MockResp(200, {
                    "events": [{"eventAction": "registration", "eventDate": "2010-05-01T00:00:00Z"}],
                    "entities": [{"roles": ["registrar"], "vcardArray": ["vcard", [["fn", {}, "text", "Example Registrar LLC"]]]}],
                    "country": "US",
                })
            if "dns.google/resolve" in url and "type=A" in url:
                return _MockResp(200, {"Answer": [{"TTL": 300}]})
            if "dns.google/resolve" in url and "type=MX" in url:
                return _MockResp(200, {"Answer": [{"data": "10 mx.public-portal.example."}]})
            if "dns.google/resolve" in url and "type=NS" in url:
                return _MockResp(200, {"Answer": [{"data": "ns1.public-portal.example."}]})
            if "rdap.org/ip/" in url:
                return _MockResp(200, {"name": "EXAMPLE-NET", "country": "US"})
            if url == "https://public-portal.example/start":
                return _MockResp(302, headers={"location": "https://public-portal.example/final"})
            if url == "https://public-portal.example/final":
                return _MockResp(
                    200,
                    text="<html><script src='https://cdn.other.example/app.js'></script></html>",
                    headers={"server": "nginx", "content-type": "text/html"},
                )
            return _MockResp(404, {})

    monkeypatch.setattr(httpx, "AsyncClient", _MockAsyncClient)

    dom_ev = await DomainIntelAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dom_ev.field_provenance["whois"] == "Observed"
    assert dom_ev.raw_metrics["registrar"] == "Example Registrar LLC"
    assert dom_ev.raw_metrics["domain_age_days"] > 365

    dns_ev = await DnsInfrastructureAgent().run("https://public-portal.example/start", "public-portal.example")
    assert dns_ev.field_provenance["asn_geoip"] == "Observed"
    assert dns_ev.field_provenance["mx_ttl_ns"] == "Observed"
    assert dns_ev.field_provenance["http_redirects"] == "Observed"
    assert dns_ev.raw_metrics["asn"] == "EXAMPLE-NET"
    assert dns_ev.raw_metrics["hosting_country"] == "US"
    assert dns_ev.raw_metrics["has_mx_records"] is True
    assert dns_ev.raw_metrics["dns_ttl"] == 300
    assert dns_ev.raw_metrics["nameservers"] == ["ns1.public-portal.example"]
    assert dns_ev.raw_metrics["http_probe"]["redirect_hops"] == 1
    assert dns_ev.raw_metrics["http_probe"]["final_url"] == "https://public-portal.example/final"

    # Verify browser_worker collects real-time network_requests & redirect chain cleanly
    listeners = {}

    class _FakeRequest:
        def __init__(self, url, method="GET", resource_type="document", redirected_from=None):
            self.url = url
            self.method = method
            self.resource_type = resource_type
            self.redirected_from = redirected_from

    class _FakeResp:
        def __init__(self, url, status, req):
            self.url = url
            self.status = status
            self.request = req

    class _FakeNetPage:
        url = "https://public-portal.example/final"

        def set_default_timeout(self, ms): pass
        def on(self, ev, fn): listeners[ev] = fn
        async def route(self, pattern, handler): pass

        async def goto(self, url, **kw):
            r1 = _FakeRequest("https://public-portal.example/start", "GET", "document")
            r2 = _FakeRequest("https://public-portal.example/final", "GET", "document", redirected_from=r1)
            api_req = _FakeRequest("https://api.partner.example/v1/session", "POST", "xhr")
            listeners["request"](r1)
            listeners["request"](r2)
            listeners["request"](api_req)
            listeners["response"](_FakeResp("https://public-portal.example/final", 200, r2))
            listeners["response"](_FakeResp("https://api.partner.example/v1/session", 200, api_req))
            return _FakeResp("https://public-portal.example/final", 200, r2)

        async def wait_for_load_state(self, *a, **kw): pass
        async def wait_for_timeout(self, ms): pass
        async def title(self): return "Public Portal"
        async def query_selector_all(self, sel): return []
        async def query_selector(self, sel): return None
        async def screenshot(self, path, **kw):
            with open(path, "wb") as f:
                f.write(b"\x89PNG\r\n")

    class _FakeNetContext:
        async def new_page(self): return _FakeNetPage()
        async def close(self): pass

    class _FakeNetBrowser:
        async def new_context(self, **kw): return _FakeNetContext()
        async def close(self): pass

    class _FakeNetPlaywrightCM:
        async def __aenter__(self):
            class _P:
                class chromium:
                    @staticmethod
                    async def launch(**kw): return _FakeNetBrowser()
            return _P()
        async def __aexit__(self, *args): return False

    fake_pw_mod = types.ModuleType("playwright.async_api")
    fake_pw_mod.async_playwright = lambda: _FakeNetPlaywrightCM()
    monkeypatch.setitem(sys.modules, "playwright", types.ModuleType("playwright"))
    monkeypatch.setitem(sys.modules, "playwright.async_api", fake_pw_mod)

    out_png = str(tmp_path / "net.png")
    w_res = await run_worker_capture("https://public-portal.example/start", out_png)
    dom = w_res["dom_data"]
    assert dom["load_status"] == "SUCCESS"
    assert dom["http_status"] == 200
    assert dom["api_calls_count"] == 1
    assert "api.partner.example" in dom["third_party_domains"]
    assert len(dom["redirect_chain"]) == 2
    assert len(dom["network_requests"]) == 3


@pytest.mark.asyncio
async def test_domain_not_present_and_placeholder_detection(monkeypatch):
    import socket
    from backend.app.services.browser_service import browser_service, detect_placeholder_page
    from backend.app.agents.dns_agent import DnsInfrastructureAgent
    from backend.app.agents.url_agent import UrlAnalysisAgent
    from backend.app.agents.risk_agent import RiskAnalysisAgent

    # 1. Placeholder detection guard: catches 'Coming Soon / working on it' pages, ignores large normal sites
    is_ph, markers = detect_placeholder_page("Coming Soon", "We're working on it! This site is currently under construction.")
    assert is_ph is True
    assert "coming soon" in markers
    assert "under construction" in markers

    large_live_body = ("Welcome to our enterprise product catalog with active checkout and API documentation. " * 20) + " New dark theme coming soon in Q4."
    is_ph_rich, _ = detect_placeholder_page("Enterprise Cloud Platform", large_live_body)
    assert is_ph_rich is False

    # 2. NXDOMAIN -> explicit 'URL not present' summary while keeping INSUFFICIENT_EVIDENCE verdict contract
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: (_ for _ in ()).throw(socket.gaierror(8, "nodename nor servname provided")))
    dns_missing = await DnsInfrastructureAgent().run("https://never-registered-example.pages.dev", "never-registered-example.pages.dev", {"investigation_id": "inv-nx-1"})
    assert dns_missing.raw_metrics["dns_resolvable"] is False
    assert dns_missing.raw_metrics["site_presence"] == "DOMAIN_NOT_PRESENT"
    assert any("NOT PRESENT" in f for f in dns_missing.findings)

    url_ev = await UrlAnalysisAgent().run("https://never-registered-example.pages.dev", "never-registered-example.pages.dev", {"investigation_id": "inv-nx-1"})
    decision_agent = RiskAnalysisAgent()
    report_missing = decision_agent.build_final_report(
        investigation_id="inv-nx-1",
        target_url="https://never-registered-example.pages.dev",
        domain="never-registered-example.pages.dev",
        evidence_map={"url_analysis": url_ev, "dns_infra": dns_missing},
    )
    assert report_missing.overall_verdict == "INSUFFICIENT_EVIDENCE"
    assert report_missing.evidence_quality["site_presence"] == "DOMAIN_NOT_PRESENT"
    assert "URL not present (NXDOMAIN)" in report_missing.summary

    # 3. Placeholder live DOM ('Coming Soon / We're working on it') -> PLACEHOLDER_COMING_SOON surfaced cleanly
    vision_ph = await browser_service.analyze_with_gemini_vision(
        "",
        "https://placeholder-site.example",
        {
            "is_live_capture": True,
            "capture_mode": "isolated_live",
            "load_status": "SUCCESS",
            "title": "Coming Soon",
            "text_snippet": "We're working on it! This site is currently under construction. Please check back soon.",
            "has_login_fields": False,
        },
        demo_mode=False,
    )
    assert vision_ph["site_presence"] == "PLACEHOLDER_COMING_SOON"
    assert vision_ph["placeholder_detected"] is True
    assert any("Coming Soon" in f for f in vision_ph["findings"])

