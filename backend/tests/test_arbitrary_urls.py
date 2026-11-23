import pytest
from backend.app.models.schemas import InvestigationRequest
from backend.app.orchestrator.graph import orchestrator

@pytest.mark.asyncio
async def test_arbitrary_unseen_benign_url():
    """Verify that any arbitrary benign link outside dataset is fully investigated."""
    request = InvestigationRequest(url="https://www.wikipedia.org/wiki/Computer_security")
    report = await orchestrator.run(request)

    assert report.target_url.startswith("https://www.wikipedia.org")
    assert report.domain == "www.wikipedia.org"
    assert report.overall_verdict in ["BENIGN", "SUSPICIOUS"]
    assert 0 <= report.risk_score <= 100
    assert report.risk_tier in ["LOW", "MEDIUM"]
    assert "url_analysis" in report.agent_evidence
    assert "visual_analysis" in report.agent_evidence
    assert "debate_verification" in report.agent_evidence
    assert report.stix_bundle is not None
    assert report.stix_bundle.get("type") == "bundle"

@pytest.mark.asyncio
async def test_arbitrary_unseen_phishing_url():
    """Verify that any arbitrary malicious link outside dataset is correctly flagged."""
    request = InvestigationRequest(url="http://completely-new-unseen-phish99.xyz/sbi/kyc-update-verify.php")
    report = await orchestrator.run(request)

    assert report.domain == "completely-new-unseen-phish99.xyz"
    assert report.overall_verdict == "MALICIOUS"
    assert report.risk_score >= 60
    assert report.risk_tier in ["HIGH", "CRITICAL"]
    assert len(report.mitre_techniques) > 0
    assert report.stix_bundle is not None

@pytest.mark.asyncio
async def test_arbitrary_bare_domain_without_scheme():
    """Verify that bare domains like 'fastapi.tiangolo.com' are automatically canonicalized and processed."""
    request = InvestigationRequest(url="fastapi.tiangolo.com/tutorial")
    report = await orchestrator.run(request)

    assert report.domain == "fastapi.tiangolo.com"
    assert report.target_url.startswith("https://")
    assert report.overall_verdict is not None
    assert report.risk_score >= 0
