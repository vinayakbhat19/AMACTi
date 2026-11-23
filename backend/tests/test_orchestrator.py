import pytest
from backend.app.orchestrator.graph import orchestrator
from backend.app.models.schemas import InvestigationRequest

@pytest.mark.asyncio
async def test_orchestrator_phishing_investigation():
    req = InvestigationRequest(url="http://sbi-reward-points-claim.xyz/sbi/verify")
    events = []

    async def callback(event):
        events.append(event)

    report = await orchestrator.run(req, status_callback=callback)

    assert report is not None
    assert report.domain == "sbi-reward-points-claim.xyz"
    assert report.overall_verdict == "MALICIOUS"
    assert report.risk_score >= 60
    assert len(report.agent_evidence) == 9  # All 9 agents participated!
    assert len(report.debate_turns) == 3
    assert report.stix_bundle is not None
    assert len(report.threat_graph.nodes) > 0
    assert len(events) >= 5

@pytest.mark.asyncio
async def test_orchestrator_benign_investigation():
    req = InvestigationRequest(url="https://onlinesbi.sbi")
    report = await orchestrator.run(req)

    assert report is not None
    assert report.domain == "onlinesbi.sbi"
    assert report.overall_verdict == "BENIGN"
    assert report.risk_score <= 35
    assert len(report.agent_evidence) == 9
