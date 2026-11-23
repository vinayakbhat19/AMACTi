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
async def test_domain_intel_agent():
    agent = DomainIntelAgent()
    ev = await agent.run("http://paytm-kyc-portal.top", "paytm-kyc-portal.top")
    assert ev.raw_metrics["is_squatting"] is True
    assert "Paytm" in ev.raw_metrics["impersonated_brand"]

@pytest.mark.asyncio
async def test_threat_intel_agent():
    agent = ThreatIntelAgent()
    ev = await agent.run("http://sbi-kyc-update.xyz", "sbi-kyc-update.xyz")
    assert ev.verdict == "MALICIOUS"
    assert len(ev.raw_metrics["mapped_techniques"]) > 0

@pytest.mark.asyncio
async def test_episodic_memory_agent():
    agent = EpisodicMemoryAgent()
    ev = await agent.run("http://sbi-reward-points-claim.xyz/sbi/verify", "sbi-reward-points-claim.xyz")
    assert len(ev.raw_metrics["matched_campaigns"]) > 0
    assert ev.raw_metrics["node_count"] >= 5

@pytest.mark.asyncio
async def test_debate_verification_agent():
    agent = DebateVerificationAgent()
    ev = await agent.run(
        "http://sbi-kyc-update.xyz",
        "sbi-kyc-update.xyz",
        {"evidence_map": {"visual_analysis": {"risk_score": 0.9, "raw_metrics": {"detected_brand": "SBI"}}}}
    )
    assert len(ev.raw_metrics["debate_turns"]) == 3
    assert ev.raw_metrics["debate_turns"][0]["speaker"] == "Prosecutor"
    assert ev.raw_metrics["debate_turns"][1]["speaker"] == "Defender"
    assert ev.raw_metrics["debate_turns"][2]["speaker"] == "Chief Arbiter"
