import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.config import settings
from backend.app.database import init_db

client = TestClient(app)

@pytest.fixture(scope="module", autouse=True)
def _init_test_database():
    init_db()


@pytest.fixture(autouse=True)
def _disable_live_internet_tools_in_offline_tests(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", False)

@pytest.fixture
def analyst_headers(monkeypatch):
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", "test-admin-token")
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)
    return {"Authorization": "Bearer test-analyst-token"}

def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "HEALTHY"
    assert res.json()["agents"] == 9

def test_rest_requires_auth_fail_closed(monkeypatch):
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)
    assert client.get("/api/status").status_code == 401
    assert client.get("/api/investigations").status_code == 401

    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    assert client.get("/api/status").status_code == 401
    assert client.get("/api/status", headers={"Authorization": "Bearer wrong-token"}).status_code == 401
    assert client.get("/api/gateway/metrics").status_code == 401
    assert client.get("/api/taxii2/collections").status_code == 401

def test_websocket_requires_auth(monkeypatch):
    from starlette.websockets import WebSocketDisconnect
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/investigate"):
            pass

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/investigate?token=wrong-token"):
            pass

def test_websocket_authenticated_handshake(monkeypatch):
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.models.schemas import InvestigationReport

    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")

    async def fake_run(request, status_callback=None):
        if status_callback:
            await status_callback({"step": "MOCK", "progress": 50})
        return InvestigationReport(
            id="ws-mock-1",
            target_url=request.url,
            domain="example.test",
            created_at="2026-01-01T00:00:00Z",
            overall_verdict="INSUFFICIENT_EVIDENCE",
            risk_score=10,
            risk_tier="INSUFFICIENT",
            confidence=0.2,
            summary="Mock WS test report",
        )

    monkeypatch.setattr(orchestrator, "run", fake_run)

    with client.websocket_connect("/ws/investigate", headers={"Authorization": "Bearer test-analyst-token"}) as ws:
        ws.send_json({"url": "https://example.test", "demo_mode": False})
        msg1 = ws.receive_json()
        msg2 = ws.receive_json()
        assert msg1["type"] == "PROGRESS"
        assert msg2["type"] == "COMPLETE"
        assert msg2["report"]["id"] == "ws-mock-1"

def test_status_endpoint(analyst_headers):
    res = client.get("/api/status", headers=analyst_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ONLINE"
    assert data["agents_count"] == 9

def test_dataset_endpoint(analyst_headers):
    res = client.get("/api/dataset", headers=analyst_headers)
    assert res.status_code == 200
    data = res.json()
    assert len(data) >= 10

def test_taxii_collections(analyst_headers):
    res = client.get("/api/taxii2/collections", headers=analyst_headers)
    assert res.status_code == 200
    assert len(res.json()["collections"]) > 0

def test_report_ownership_isolation(monkeypatch):
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.models.schemas import InvestigationReport

    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", "tok-alice:alice:analyst,tok-bob:bob:analyst,tok-admin:secadmin:admin")

    alice_h = {"Authorization": "Bearer tok-alice"}
    bob_h = {"Authorization": "Bearer tok-bob"}
    admin_h = {"Authorization": "Bearer tok-admin"}

    async def fake_run(request, status_callback=None):
        return InvestigationReport(
            id="own-alice-1",
            target_url=request.url,
            domain="example.test",
            created_at="2026-01-01T00:00:00Z",
            overall_verdict="MALICIOUS",
            risk_score=85,
            risk_tier="HIGH",
            confidence=0.6,
            summary="Mock report for ownership test",
            stix_bundle={"type": "bundle", "id": "bundle--own-1", "objects": [{"id": "indicator--own-1"}]},
        )

    monkeypatch.setattr(orchestrator, "run", fake_run)

    # Alice creates investigation via REST
    create_res = client.post("/api/investigate", json={"url": "https://example.test"}, headers=alice_h)
    assert create_res.status_code == 200
    assert create_res.json()["owner_id"] == "alice"

    # Alice sees it in list, detail, stix, and taxii
    assert any(r["id"] == "own-alice-1" for r in client.get("/api/investigations", headers=alice_h).json())
    assert client.get("/api/investigations/own-alice-1", headers=alice_h).status_code == 200
    assert client.get("/api/investigations/own-alice-1/stix", headers=alice_h).status_code == 200
    assert len(client.get("/api/taxii2/collections/amacti-phishing-feed/objects", headers=alice_h).json()["objects"]) >= 1

    # Bob cannot list, fetch, export STIX, submit feedback, or pull Alice's TAXII objects
    assert not any(r["id"] == "own-alice-1" for r in client.get("/api/investigations", headers=bob_h).json())
    assert client.get("/api/investigations/own-alice-1", headers=bob_h).status_code == 403
    assert client.get("/api/investigations/own-alice-1/stix", headers=bob_h).status_code == 403
    assert client.post("/api/feedback", json={"investigation_id": "own-alice-1", "actual_verdict": "MALICIOUS"}, headers=bob_h).status_code == 403
    assert client.get("/api/taxii2/collections/amacti-phishing-feed/objects", headers=bob_h).json()["objects"] == []
    assert client.get("/api/taxii2/collections/unknown-feed/objects", headers=bob_h).status_code == 404

    # Admin can inspect across owners
    assert client.get("/api/investigations/own-alice-1", headers=admin_h).status_code == 200
    assert any(r["id"] == "own-alice-1" for r in client.get("/api/investigations", headers=admin_h).json())

def test_gateway_controls_require_admin(monkeypatch):
    from backend.app.services.model_gateway import model_gateway

    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", "test-admin-token")
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)

    analyst_h = {"Authorization": "Bearer test-analyst-token"}
    admin_h = {"Authorization": "Bearer test-admin-token"}

    # Authenticated analyst can read metrics, but cannot invoke admin gateway controls
    assert client.get("/api/gateway/metrics", headers=analyst_h).status_code == 200
    assert client.post("/api/gateway/switch", json={"mode": "heuristic"}, headers=analyst_h).status_code == 403
    assert client.post("/api/gateway/gemini/key", json={"api_key": "dummy"}, headers=analyst_h).status_code == 403
    assert client.post("/api/gateway/tool-verify", json={"url": "https://example.test"}, headers=analyst_h).status_code == 403
    assert client.get("/api/gateway/ollama/models", headers=analyst_h).status_code == 403

    # Admin can switch gateway mode
    orig_mode = model_gateway.mode
    try:
        res = client.post("/api/gateway/switch", json={"mode": "heuristic"}, headers=admin_h)
        assert res.status_code == 200
        assert res.json()["active_mode"] == "heuristic"
    finally:
        model_gateway.set_mode(orig_mode)

def test_gateway_gemini_key_does_not_write_env(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", "test-admin-token")
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)

    env_file = tmp_path / ".env"
    env_file.write_text("ORIGINAL_SECRET=keep-me\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)

    admin_h = {"Authorization": "Bearer test-admin-token"}
    orig_key = settings.GEMINI_API_KEY
    try:
        bad = client.post("/api/gateway/gemini/key", json={"api_key": "abc\nINJECTED=1"}, headers=admin_h)
        assert bad.status_code == 400

        res = client.post("/api/gateway/gemini/key", json={"api_key": "test-ephemeral-key"}, headers=admin_h)
        assert res.status_code == 200
        assert res.json()["persisted_to_env"] is False
        assert env_file.read_text(encoding="utf-8") == "ORIGINAL_SECRET=keep-me\n"
    finally:
        monkeypatch.setattr(settings, "GEMINI_API_KEY", orig_key)

def test_investigate_rate_limit_and_cors(monkeypatch):
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.models.schemas import InvestigationReport
    from backend.app.rate_limit import rate_limiter

    rate_limiter.reset()
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", "tok-alice:alice:analyst,tok-bob:bob:analyst")
    monkeypatch.setattr(settings, "RATE_LIMIT_INVESTIGATE_PER_MIN", 2)
    monkeypatch.setattr(settings, "RATE_LIMIT_API_PER_MIN", 50)

    seq = {"n": 0}
    async def fake_run(request, status_callback=None):
        seq["n"] += 1
        return InvestigationReport(
            id=f"rl-{seq['n']}",
            target_url=request.url,
            domain="example.test",
            created_at="2026-01-01T00:00:00Z",
            overall_verdict="INSUFFICIENT_EVIDENCE",
            risk_score=10,
            risk_tier="INSUFFICIENT",
            confidence=0.2,
            summary="Mock rate limit check",
        )

    monkeypatch.setattr(orchestrator, "run", fake_run)

    alice_h = {"Authorization": "Bearer tok-alice"}
    bob_h = {"Authorization": "Bearer tok-bob"}

    try:
        assert client.post("/api/investigate", json={"url": "https://example.test"}, headers=alice_h).status_code == 200
        assert client.post("/api/investigate", json={"url": "https://example.test"}, headers=alice_h).status_code == 200
        limited = client.post("/api/investigate", json={"url": "https://example.test"}, headers=alice_h)
        assert limited.status_code == 429
        assert int(limited.headers["retry-after"]) >= 1

        # Independent caller Bob has an isolated rate-limit bucket
        assert client.post("/api/investigate", json={"url": "https://example.test"}, headers=bob_h).status_code == 200

        # CORS allows configured localhost origin and blocks arbitrary origins
        good_cors = client.get("/health", headers={"Origin": "http://localhost:3000"})
        assert good_cors.headers.get("access-control-allow-origin") == "http://localhost:3000"
        bad_cors = client.get("/health", headers={"Origin": "https://untrusted.example"})
        assert bad_cors.headers.get("access-control-allow-origin") is None
    finally:
        rate_limiter.reset()

def test_explicit_migrations_fresh_and_legacy_upgrade(tmp_path):
    from sqlalchemy import create_engine, inspect, text
    from backend.app.migrations import get_applied_migrations, run_migrations

    # 1. Fresh isolated DB starts empty and records explicit migrations when executed
    fresh_db = tmp_path / "fresh.db"
    fresh_engine = create_engine(f"sqlite:///{fresh_db}", connect_args={"check_same_thread": False})
    assert inspect(fresh_engine).get_table_names() == []

    applied = run_migrations(fresh_engine)
    assert applied == [
        "0001_initial_schema",
        "0002_india_cti_metadata_columns",
        "0003_report_ownership_columns",
        "0004_investigation_traces",
    ]
    assert get_applied_migrations(fresh_engine) == applied
    # Idempotent second run applies nothing
    assert run_migrations(fresh_engine) == []

    # 2. Legacy DB without owner_id/sample_id upgrades safely preserving existing rows
    legacy_db = tmp_path / "legacy.db"
    legacy_engine = create_engine(f"sqlite:///{legacy_db}", connect_args={"check_same_thread": False})
    with legacy_engine.begin() as conn:
        conn.execute(text("CREATE TABLE investigations (id VARCHAR(64) PRIMARY KEY, target_url TEXT NOT NULL)"))
        conn.execute(text("INSERT INTO investigations (id, target_url) VALUES ('legacy-1', 'https://legacy.test')"))
        conn.execute(text("CREATE TABLE analyst_feedbacks (id INTEGER PRIMARY KEY, investigation_id VARCHAR(64) NOT NULL)"))
        conn.execute(text("CREATE TABLE india_cti_dataset (id INTEGER PRIMARY KEY, url TEXT NOT NULL)"))

    legacy_applied = run_migrations(legacy_engine)
    assert "0003_report_ownership_columns" in legacy_applied
    inv_cols = {c["name"] for c in inspect(legacy_engine).get_columns("investigations")}
    assert "owner_id" in inv_cols
    with legacy_engine.connect() as conn:
        row = conn.execute(text("SELECT id, target_url FROM investigations WHERE id = 'legacy-1'")).fetchone()
        assert row == ("legacy-1", "https://legacy.test")

def test_investigate_and_feedback(analyst_headers):
    payload = {"url": "http://paytm-kyc-verify-update.top/login.php"}
    res = client.post("/api/investigate", json=payload, headers=analyst_headers)
    assert res.status_code == 200
    report = res.json()
    assert report["overall_verdict"] == "MALICIOUS"
    assert report["risk_score"] >= 60

    inv_id = report["id"]

    # Test get investigation
    get_res = client.get(f"/api/investigations/{inv_id}", headers=analyst_headers)
    assert get_res.status_code == 200

    # Test get STIX bundle
    stix_res = client.get(f"/api/investigations/{inv_id}/stix", headers=analyst_headers)
    assert stix_res.status_code == 200
    assert stix_res.headers["content-type"] == "application/json"

    # Test feedback
    fb_res = client.post("/api/feedback", json={
        "investigation_id": inv_id,
        "actual_verdict": "MALICIOUS",
        "analyst_notes": "Confirmed phishing scam by SOC analyst",
        "is_false_positive": False
    }, headers=analyst_headers)
    assert fb_res.status_code == 200
    assert fb_res.json()["actual_verdict"] == "MALICIOUS"

@pytest.mark.asyncio
async def test_measured_telemetry_tied_to_investigation_id(monkeypatch):
    import socket
    from backend.app.services.model_gateway import ModelGatewayService, model_gateway
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.models.schemas import InvestigationRequest

    # 1. Fresh ModelGatewayService has no synthetic baseline latencies or fake Ollama fallback
    fresh_gateway = ModelGatewayService()
    initial_metrics = fresh_gateway.get_monitoring_metrics()
    assert initial_metrics["stats"]["avg_latency_ms"] is None
    assert initial_metrics["stats"]["fallback_rate_pct"] is None
    assert initial_metrics["stats"]["last_investigation_id"] is None
    assert initial_metrics["stats"]["gemini_latency_ms"] is None
    assert initial_metrics["stats"]["local_llm_latency_ms"] is None
    assert initial_metrics["stats"]["agent_speeds_ms"] == {}
    assert initial_metrics["stats"]["throughput"]["urls_per_minute"] is None
    assert initial_metrics["evaluation_benchmark"]["accuracy"] is None

    # Verify unreachable Ollama tags return [] rather than synthetic llama3.1:8b metadata
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    assert await fresh_gateway.get_ollama_models() == []

    # 2. Orchestrator execution records real per-agent & gateway telemetry keyed by investigation_id
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    prev_mode = model_gateway.mode
    model_gateway.mode = "heuristic"
    try:
        report = await orchestrator.run(
            InvestigationRequest(url="http://sbi-kyc-update.xyz/login", demo_mode=False)
        )
    finally:
        model_gateway.mode = prev_mode

    assert report.telemetry is not None
    assert report.telemetry["investigation_id"] == report.id
    assert report.telemetry["total_duration_ms"] > 0
    assert set(report.telemetry["agent_timings_ms"].keys()) == set(report.agent_evidence.keys())

    metrics = model_gateway.get_monitoring_metrics()
    assert metrics["stats"]["last_investigation_id"] == report.id
    assert any(item["investigation_id"] == report.id for item in metrics["recent_investigations"])
    assert any(log.get("investigation_id") == report.id for log in metrics["recent_routing_logs"])
    assert metrics["stats"]["throughput"]["urls_per_minute"] > 0
    assert set(metrics["stats"]["agent_speeds_ms"].keys()) >= set(report.telemetry["agent_timings_ms"].keys())


def test_websocket_versioned_stream_events_sanitization_and_persistence_failure(monkeypatch):
    import json as _json
    import socket
    from datetime import datetime
    import backend.app.api.websocket as ws_mod
    from backend.app.services.stream_events import sanitize_stream_value

    # 1. Verify stream sanitizer strips sensitive keys
    sanitized = sanitize_stream_value({
        "agent_id": "risk_analysis",
        "prompt": "SECRET PROMPT",
        "api_key": "sk-secret",
        "password": "hunter2",
        "reasoning_thoughts": "private chain",
        "raw_html": "<html>secret</html>",
        "screenshot_data_uri": "data:image/png;base64,AAA",
        "nested": {"token": "tok-123", "safe": "ok"},
    })
    dumped = _json.dumps(sanitized)
    for forbidden in ("SECRET PROMPT", "sk-secret", "hunter2", "private chain", "<html>", "tok-123", "data:image/png"):
        assert forbidden not in dumped
    assert sanitized["agent_id"] == "risk_analysis"
    assert sanitized["nested"] == {"safe": "ok"}

    # 2. Live offline WebSocket stream emits full versioned 3.0 events + persistence_failed notice
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", "")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "secret-gemini-never-leak")
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    def fail_save(db, report, owner_id=None):
        raise RuntimeError("simulated disk full")

    monkeypatch.setattr(ws_mod, "save_investigation_report", fail_save)

    frames = []
    with client.websocket_connect("/ws/investigate", headers={"Authorization": "Bearer test-analyst-token"}) as ws:
        ws.send_json({"url": "http://sbi-kyc-update.xyz/login", "demo_mode": False})
        while True:
            frame = ws.receive_json()
            frames.append(frame)
            if frame.get("type") == "COMPLETE":
                break

    event_frames = [f["event"] for f in frames if "event" in f]
    assert len(event_frames) >= 15

    # Every event adheres to schema_version 3.0 with strictly increasing seq & single investigation_id
    inv_ids = {e["investigation_id"] for e in event_frames}
    assert len(inv_ids) == 1
    seqs = [e["seq"] for e in event_frames]
    assert seqs == sorted(seqs) and len(set(seqs)) == len(seqs)
    for e in event_frames:
        assert e["schema_version"] == "3.0"
        datetime.fromisoformat(e["timestamp"])

    seen_types = {e["event_type"] for e in event_frames}
    for required_type in (
        "investigation_started",
        "agent_started",
        "tool_started",
        "tool_completed",
        "tool_failed",
        "evidence_collected",
        "agent_completed",
        "score_updated",
        "report_completed",
        "persistence_failed",
    ):
        assert required_type in seen_types

    # Ensure provisional score_updated precedes final score_updated
    score_events = [e for e in event_frames if e["event_type"] == "score_updated"]
    assert len(score_events) >= 2
    assert score_events[0]["payload"]["provisional"] is True
    assert score_events[-1]["payload"]["provisional"] is False

    # Ensure no credentials leak into event stream
    stream_text = _json.dumps(event_frames)
    assert "secret-gemini-never-leak" not in stream_text

    complete_frame = frames[-1]
    assert complete_frame["type"] == "COMPLETE"
    assert complete_frame["persistence_failed"] is True
    assert "simulated disk full" in complete_frame["persistence_error"]


def test_websocket_cancellation_stops_run(monkeypatch):
    import asyncio
    from backend.app.orchestrator.graph import orchestrator

    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "test-analyst-token")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)

    cancelled_flag = {"hit": False}

    async def slow_run(request, status_callback=None):
        if status_callback:
            await status_callback({
                "schema_version": "3.0",
                "event_type": "investigation_started",
                "investigation_id": "inv-cancel-ws",
                "seq": 1,
                "timestamp": "2026-12-01T11:00:00Z",
                "status": "started",
                "message": "started",
            })
        try:
            await asyncio.sleep(5)
        except asyncio.CancelledError:
            cancelled_flag["hit"] = True
            raise

    monkeypatch.setattr(orchestrator, "run", slow_run)

    with client.websocket_connect("/ws/investigate", headers={"Authorization": "Bearer test-analyst-token"}) as ws:
        ws.send_json({"url": "https://example.test", "demo_mode": False})
        msg1 = ws.receive_json()
        assert msg1["type"] == "investigation_started"
        ws.send_json({"action": "cancel"})
        msg2 = ws.receive_json()
        assert msg2["type"] == "investigation_cancelled"
        assert msg2["event"]["investigation_id"] == "inv-cancel-ws"
        assert msg2["event"]["seq"] == 2

    assert cancelled_flag["hit"] is True


def test_api_quota_exhaustion_429_isolation_and_gateway_summary_schema(monkeypatch):
    import socket
    from backend.app.rate_limit import rate_limiter
    from backend.app.services.model_gateway import model_gateway

    rate_limiter.reset()
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", "tok-user-a:user-a:analyst,tok-user-b:user-b:analyst")
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "RATE_LIMIT_INVESTIGATE_PER_MIN", 2)
    monkeypatch.setattr(settings, "RATE_LIMIT_API_PER_MIN", 50)
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )

    headers_a = {"Authorization": "Bearer tok-user-a"}
    headers_b = {"Authorization": "Bearer tok-user-b"}

    prev_mode = model_gateway.mode
    model_gateway.mode = "auto"
    try:
        res1 = client.post("/api/investigate", json={"url": "http://sbi-kyc-update.xyz/login", "demo_mode": False}, headers=headers_a)
        res2 = client.post("/api/investigate", json={"url": "http://sbi-kyc-update.xyz/verify", "demo_mode": False}, headers=headers_a)
        res3_quota = client.post("/api/investigate", json={"url": "http://sbi-kyc-update.xyz/quota", "demo_mode": False}, headers=headers_a)

        assert res1.status_code == 200
        assert res2.status_code == 200
        assert res3_quota.status_code == 429
        assert "Retry-After" in res3_quota.headers

        # Independent caller B is unaffected by user-a's quota exhaustion
        res_b = client.post("/api/investigate", json={"url": "http://sbi-kyc-update.xyz/other", "demo_mode": False}, headers=headers_b)
        assert res_b.status_code == 200
        body = res_b.json()
        gw = body.get("gateway_summary")
        assert gw is not None
        assert gw["status"] == "unavailable"
        assert gw["affects_verdict"] is False
        assert gw["actual_provider"] == "none"
    finally:
        model_gateway.mode = prev_mode
        rate_limiter.reset()


@pytest.mark.asyncio
async def test_phase7_security_stix_taxii_scoping_gateway_privacy_and_worker_env(monkeypatch):
    from backend.app.database import SessionLocal
    from backend.app.models.db_models import InvestigationDB
    from backend.app.services.browser_worker import build_sanitized_worker_env, run_worker_capture
    from backend.app.services.model_gateway import model_gateway
    from backend.app.services.stix_service import generate_stix_bundle, validate_stix_bundle

    # 1. STIX escaping & validation rejects malformed or confidence-hallucinated bundles
    bundle = generate_stix_bundle(
        "stix-escape-1",
        "http://evil.test/login?q='OR'1'='1",
        "evil.test",
        "MALICIOUS",
        92,
        [],
        targeted_brand="Demo Brand",
    )
    ok, errs = validate_stix_bundle(bundle)
    assert ok is True, errs
    indicator = [o for o in bundle["objects"] if o["type"] == "indicator"][0]
    assert "\\'OR\\'1\\'=\\'1" in indicator["pattern"]

    bad_bundle = {
        "type": "bundle",
        "id": "bundle--bad-1",
        "objects": [{"type": "indicator", "spec_version": "2.1", "id": "indicator--12345678-1234", "pattern": "[url:value='x']", "pattern_type": "stix", "valid_from": "2026-12-01T00:00:00Z", "confidence": 99}],
    }
    bad_ok, bad_errs = validate_stix_bundle(bad_bundle)
    assert bad_ok is False
    assert any("confidence" in e for e in bad_errs)

    # 2. TAXII excludes simulated demo_mode records & gateway/metrics redacts cross-tenant logs for non-admin
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", "tok-analyst:alice:analyst,tok-admin:secops:admin")
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    analyst_h = {"Authorization": "Bearer tok-analyst"}
    admin_h = {"Authorization": "Bearer tok-admin"}

    db = SessionLocal()
    try:
        db.add(InvestigationDB(
            id="demo-taxii-skip",
            owner_id="alice",
            target_url="http://demo-only.test",
            domain="demo-only.test",
            overall_verdict="MALICIOUS",
            risk_score=95,
            risk_tier="CRITICAL",
            confidence=0.8,
            summary="Demo scan",
            targeted_brand="Demo",
            report_data={"demo_mode": True, "stix_bundle": bundle},
        ))
        db.commit()
    finally:
        db.close()

    taxii_res = client.get("/api/taxii2/collections/amacti-phishing-feed/objects", headers=analyst_h)
    assert taxii_res.status_code == 200
    assert "application/taxii+json" in taxii_res.headers["content-type"]
    assert taxii_res.json().get("more") is False
    taxii_ids = {obj.get("id") for obj in taxii_res.json().get("objects", [])}
    assert indicator["id"] not in taxii_ids

    model_gateway._log_event("Primary check for secret-tenant-domain.example", "Google Gemini", 10.0, investigation_id="inv-priv-1")
    m_analyst = client.get("/api/gateway/metrics", headers=analyst_h)
    m_admin = client.get("/api/gateway/metrics", headers=admin_h)
    assert m_analyst.status_code == 200
    assert m_analyst.json()["recent_routing_logs"] == []
    assert m_analyst.json()["recent_investigations"] == []
    assert m_admin.status_code == 200
    assert len(m_admin.json()["recent_routing_logs"]) >= 1

    # 3. URL input length cap enforced at API boundary
    too_long_url = "https://example.test/" + ("a" * 2100)
    res_long = client.post("/api/investigate", json={"url": too_long_url}, headers=analyst_h)
    assert res_long.status_code == 422

    # 4. Isolated browser worker strips secrets from env & enforces outbound SSRF policy
    monkeypatch.setenv("GEMINI_API_KEY", "secret-key-must-not-pass")
    monkeypatch.setenv("AMACTI_API_TOKEN", "secret-token-must-not-pass")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///secret.db")
    clean_env = build_sanitized_worker_env()
    for secret_k in ("GEMINI_API_KEY", "AMACTI_API_TOKEN", "DATABASE_URL"):
        assert secret_k not in clean_env

    blocked_res = await run_worker_capture("http://127.0.0.1:8000/admin", "/tmp/unused_blocked.png")
    assert blocked_res["dom_data"]["load_status"] == "BLOCKED"
    assert blocked_res["dom_data"]["error_code"] == "OUTBOUND_POLICY_BLOCKED"


@pytest.mark.asyncio
async def test_phase8_health_live_ready_and_structured_trace_telemetry(monkeypatch):
    import socket
    import sqlalchemy
    from backend.app.main import engine
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.services.model_gateway import model_gateway

    # 1. Separate liveness and readiness probes
    live_res = client.get("/health/live")
    assert live_res.status_code == 200
    assert live_res.json()["status"] == "ALIVE"

    ready_res = client.get("/health/ready")
    assert ready_res.status_code == 200
    assert ready_res.json()["status"] == "READY"
    assert ready_res.json()["migrations_applied"] >= 3

    # Failing DB connectivity yields HTTP 503 on readiness while liveness stays 200
    def _fail_connect():
        raise RuntimeError("synthetic db unreachable")

    monkeypatch.setattr(engine, "connect", _fail_connect)
    ready_fail = client.get("/health/ready")
    assert ready_fail.status_code == 503
    assert ready_fail.json()["status"] == "NOT_READY"
    assert client.get("/health/live").status_code == 200
    monkeypatch.undo()

    # 2. Structured trace metrics record verdict outcomes, tool errors/timeouts & queue wait
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))],
    )
    prev_mode = model_gateway.mode
    model_gateway.mode = "heuristic"
    try:
        rep = await orchestrator.run(InvestigationRequest(url="http://sbi-kyc-update.xyz/verify", demo_mode=False))
    finally:
        model_gateway.mode = prev_mode

    metrics = model_gateway.get_monitoring_metrics()
    assert metrics["stats"]["last_investigation_id"] == rep.id
    assert metrics["stats"]["verdict_outcomes"].get(rep.overall_verdict, 0) >= 1
    assert metrics["stats"]["avg_queue_wait_ms"] is not None
    assert metrics["stats"]["tool_error_count"] >= 0
    assert metrics["stats"]["tool_timeout_count"] >= 0


def test_final_acceptance_demo_end_to_end(monkeypatch):
    import asyncio
    import socket
    import ssl
    from backend.app.benchmarks.concurrency_eval import compute_max_window_overlap
    from backend.app.models.schemas import InvestigationRequest
    from backend.app.orchestrator.graph import orchestrator
    from backend.app.rate_limit import rate_limiter
    from backend.app.services.model_gateway import model_gateway

    rate_limiter.reset()
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", "tok-demo-acc:demo-user:analyst")
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_LLM_URL", "http://127.0.0.1:19999/v1")
    monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", "")

    sample_png_uri = (
        "data:image/png;base64,"
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    )
    headers = {"Authorization": "Bearer tok-demo-acc"}

    # Socket replay: Run 1 has valid HTTPS/TLS on a non-benign domain (creates contradiction with phishing lure & login form)
    dns_state = {"resolvable": True}

    def _getaddrinfo(host, port, *a, **kw):
        if dns_state["resolvable"]:
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("198.51.100.77", int(port or 0)))]
        raise socket.gaierror(8, "NXDOMAIN replay")

    class _Sock:
        def settimeout(self, t): pass
        def connect_ex(self, addr):
            return 0 if (dns_state["resolvable"] and int(addr[1]) == 443) else 111
        def close(self): pass

    class _TLSRaw:
        def __enter__(self): return self
        def __exit__(self, *a): return False

    class _TLSSock:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def getpeercert(self, binary_form=False):
            return {"subject": ((("commonName", "partner-auth-verify.example"),),)}

    orig_wrap = ssl.SSLContext.wrap_socket
    import backend.app.agents.dns_agent as dns_agent_mod
    import types

    def _dns_create_connection(addr, timeout=2.5):
        if dns_state["resolvable"] and int(addr[1]) == 443:
            return _TLSRaw()
        raise OSError("closed")

    fake_dns_socket = types.SimpleNamespace(
        AF_INET=socket.AF_INET,
        AF_INET6=socket.AF_INET6,
        SOCK_STREAM=socket.SOCK_STREAM,
        IPPROTO_TCP=socket.IPPROTO_TCP,
        gaierror=socket.gaierror,
        getaddrinfo=_getaddrinfo,
        socket=lambda *a, **kw: _Sock(),
        create_connection=_dns_create_connection,
    )
    monkeypatch.setattr(socket, "getaddrinfo", _getaddrinfo)
    monkeypatch.setattr(dns_agent_mod, "socket", fake_dns_socket)
    monkeypatch.setattr(ssl.SSLContext, "wrap_socket", lambda self, s, *a, **kw: _TLSSock() if isinstance(s, _TLSRaw) else orig_wrap(self, s, *a, **kw))

    # Ensure >= 2 overlapping wave-1 collectors while reputation times out cleanly
    orig_url_analyze = orchestrator.url_agent.analyze
    orig_dom_analyze = orchestrator.domain_agent.analyze
    orig_rep_analyze = orchestrator.reputation_agent.analyze

    async def _slow_url(u, d, ctx):
        await asyncio.sleep(0.03)
        return await orig_url_analyze(u, d, ctx)

    async def _slow_dom(u, d, ctx):
        await asyncio.sleep(0.03)
        return await orig_dom_analyze(u, d, ctx)

    async def _timeout_rep(u, d, ctx):
        await asyncio.sleep(0.5)
        return await orig_rep_analyze(u, d, ctx)

    orig_orch_run = orchestrator.run

    async def _acceptance_run_1(req, status_callback=None):
        return await orig_orch_run(
            req,
            status_callback=status_callback,
            max_concurrent_workers=4,
            tool_timeout_seconds=0.25,
            investigation_timeout_seconds=10.0,
            replay_frame={
                "source_ref": "replay:acceptance_demo#frame1",
                "data_uri": sample_png_uri,
                "dom_data": {
                    "title": "Partner Verify Login",
                    "has_login_fields": True,
                    "inputs": [{"type": "password", "name": "password"}],
                    "captured_at": "2026-12-01T11:25:00+00:00",
                },
            },
        )

    prev_mode = model_gateway.mode
    model_gateway.mode = "heuristic"
    try:
        # Run 1: Overlapping agents + timed-out reputation + browser replay capture + contradictory signals
        monkeypatch.setattr(orchestrator.url_agent, "analyze", _slow_url)
        monkeypatch.setattr(orchestrator.domain_agent, "analyze", _slow_dom)
        monkeypatch.setattr(orchestrator.reputation_agent, "analyze", _timeout_rep)
        monkeypatch.setattr(orchestrator, "run", _acceptance_run_1)

        frames = []
        with client.websocket_connect("/ws/investigate", headers=headers) as ws:
            ws.send_json({"url": "https://partner-auth-verify.example/login", "demo_mode": False, "replay_source": "acceptance_demo#frame1"})
            while True:
                fr = ws.receive_json()
                frames.append(fr)
                if fr.get("type") == "COMPLETE":
                    break

        stream_events = [f["event"] for f in frames if "event" in f]
        complete_report = frames[-1]["report"]
        inv_id = complete_report["id"]

        # Verify streamed activity, overlap, timeout event, and screenshot frame
        assert any(e["event_type"] == "tool_failed" and e["agent_id"] == "reputation" and e["status"] == "timed_out" for e in stream_events)
        assert any(e["tool"] == "playwright_browser_capture" and e["event_type"] == "tool_completed" and e["payload"].get("capture_preview_uri") == sample_png_uri for e in stream_events)
        assert complete_report["screenshot_data_uri"] == sample_png_uri
        assert len(complete_report["contradictions"]) >= 1
        plan = complete_report["telemetry"]["execution_plan"]
        assert plan["max_concurrent_observed"] >= 2
        assert compute_max_window_overlap(plan["worker_windows"]) >= 2

        # Every completed, partial, or failed agent has an explanation
        assert len(complete_report["agent_evidence"]) == 9
        for aid, ev in complete_report["agent_evidence"].items():
            assert ev["summary"]
            assert ev["structured_summary"]["checked"]
            assert ev["structured_summary"]["found"]
            assert ev["evidence_id"] in ev["structured_summary"]["linked_evidence_ids"]

        # Recompute final score directly from ScoreExplanation
        se = complete_report["score_explanation"]
        raw_sum = se["base_score"] + sum(c["delta_points"] for c in se["contributions"])
        expected_score = int(round(min(100.0, max(0.0, raw_sum))))
        assert se["final_score"] == expected_score == complete_report["risk_score"]
        assert any(c["agent_id"] == 6 and c["delta_points"] == 0.0 for c in se["contributions"])

        # Saved report fetched via REST matches streamed COMPLETE report
        saved = client.get(f"/api/investigations/{inv_id}", headers=headers)
        assert saved.status_code == 200
        saved_json = saved.json()
        assert saved_json["id"] == inv_id
        assert saved_json["risk_score"] == complete_report["risk_score"]
        assert saved_json["overall_verdict"] == complete_report["overall_verdict"]
        assert saved_json["screenshot_data_uri"] == sample_png_uri
        assert saved_json["contradictions"] == complete_report["contradictions"]

        # Run 2: Removing key evidence (DNS unreachable, capture disabled, reputation timeout) -> INSUFFICIENT_EVIDENCE & Capture unavailable
        dns_state["resolvable"] = False

        async def _acceptance_run_2(req, status_callback=None):
            return await orig_orch_run(
                req,
                status_callback=status_callback,
                max_concurrent_workers=4,
                tool_timeout_seconds=0.25,
                investigation_timeout_seconds=10.0,
            )

        monkeypatch.setattr(orchestrator, "run", _acceptance_run_2)
        frames2 = []
        with client.websocket_connect("/ws/investigate", headers=headers) as ws:
            ws.send_json({"url": "https://neutral-removed-evidence.example/status", "demo_mode": False})
            while True:
                fr = ws.receive_json()
                frames2.append(fr)
                if fr.get("type") == "COMPLETE":
                    break

        rep2 = frames2[-1]["report"]
        assert rep2["overall_verdict"] == "INSUFFICIENT_EVIDENCE"
        assert rep2["screenshot_data_uri"] == ""
        assert rep2["dom_data"]["load_status"] == "DISABLED"
    finally:
        model_gateway.mode = prev_mode
        rate_limiter.reset()




