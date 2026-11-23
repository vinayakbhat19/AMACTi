import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)

def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "HEALTHY"
    assert res.json()["agents"] == 9

def test_status_endpoint():
    res = client.get("/api/status")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ONLINE"
    assert data["agents_count"] == 9

def test_dataset_endpoint():
    res = client.get("/api/dataset")
    assert res.status_code == 200
    data = res.json()
    assert len(data) >= 10

def test_taxii_collections():
    res = client.get("/api/taxii2/collections")
    assert res.status_code == 200
    assert len(res.json()["collections"]) > 0

def test_investigate_and_feedback():
    payload = {"url": "http://paytm-kyc-verify-update.top/login.php"}
    res = client.post("/api/investigate", json=payload)
    assert res.status_code == 200
    report = res.json()
    assert report["overall_verdict"] == "MALICIOUS"
    assert report["risk_score"] >= 60

    inv_id = report["id"]

    # Test get investigation
    get_res = client.get(f"/api/investigations/{inv_id}")
    assert get_res.status_code == 200

    # Test get STIX bundle
    stix_res = client.get(f"/api/investigations/{inv_id}/stix")
    assert stix_res.status_code == 200
    assert stix_res.headers["content-type"] == "application/json"

    # Test feedback
    fb_res = client.post("/api/feedback", json={
        "investigation_id": inv_id,
        "actual_verdict": "MALICIOUS",
        "analyst_notes": "Confirmed phishing scam by SOC analyst",
        "is_false_positive": False
    })
    assert fb_res.status_code == 200
    assert fb_res.json()["actual_verdict"] == "MALICIOUS"
