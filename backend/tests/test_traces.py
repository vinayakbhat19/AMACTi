import json
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.config import settings
from backend.app.database import SessionLocal, init_db
from backend.app.migrations import MIGRATIONS, get_applied_migrations, run_migrations
from backend.app.models.schemas import InvestigationRequest
from backend.app.orchestrator.graph import orchestrator
from backend.app.services.model_gateway import model_gateway
from backend.app.services.retention_service import save_trace_record
from backend.app.services.stream_events import sanitize_stream_value
from backend.app.services.trace_service import sanitize_trace_dict, sanitize_trace_url


client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def _init_trace_db():
    run_migrations()
    init_db()


@pytest.fixture(autouse=True)
def _disable_live_tools(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_LIVE_INTERNET_TOOLS", False)
    monkeypatch.setattr(settings, "ENABLE_PLAYWRIGHT", False)
    monkeypatch.setattr(settings, "PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)


@pytest.mark.asyncio
async def test_trace_parallel_replay_and_relationships():
    events = []

    async def capture_cb(evt):
        events.append(evt)

    req = InvestigationRequest(url="http://sbi-kyc-update-alert.xyz/rekyc-login", replay_case_id="replay-dev-01")
    report = await orchestrator.run(req, status_callback=capture_cb)

    assert report.trace is not None
    t = report.trace
    assert t.investigation_id == report.id
    assert t.correlation_id == report.correlation_id
    assert t.activity_mode == "replay"
    assert t.replay_case_id == "replay-dev-01"
    assert t.overall_verdict == "MALICIOUS"

    # Parallel collectors share root parent and record execution windows
    root_span = f"span:{report.id}:root"
    stage1_agents = [a for a in t.agent_executions if a.stage == "stage_1_collectors"]
    assert len(stage1_agents) == 6
    agent_span_map = {a.agent_id: a.span_id for a in t.agent_executions}
    for a in stage1_agents:
        assert a.parent_id == root_span
        assert a.output_evidence_id == f"ev:{report.id}:{a.agent_id}"

    # Verify overlapping parallel timestamps (e.g. earliest Stage 1 agent finishes after another starts, or multiple ran concurrently)
    assert (report.telemetry or {}).get("execution_plan", {}).get("max_concurrent_observed", 0) >= 2

    # Tool calls link cleanly to parent agent span_id
    assert len(t.tool_calls) >= 8
    for tc in t.tool_calls:
        assert tc.parent_id == agent_span_map[tc.agent_id]
        assert tc.evidence_produced is not None

    # Guardrails & handoffs present
    policy_names = {g.policy_name for g in t.guardrails}
    assert "playwright_sandbox_execution_gate" in policy_names
    assert "advisory_verdict_isolation_guardrail" in policy_names
    assert "verdict_evidence_sufficiency_gate" in policy_names

    handoff_pairs = {(h.producer_agent_id, h.consumer_agent_id) for h in t.handoffs}
    assert ("dns_infra", "episodic_memory") in handoff_pairs
    assert ("url_analysis", "risk_analysis") in handoff_pairs
    assert ("visual_analysis", "risk_analysis") in handoff_pairs

    # Scorer attribution trace
    assert t.scoring is not None
    assert t.scoring.scorer_version == "SCORE_MATRIX_V1"
    assert t.scoring.final_verdict == report.overall_verdict
    assert len(t.scoring.contributions) > 0

    # WebSocket stream compatibility + new observable events
    evt_types = {e["event_type"] for e in events if isinstance(e, dict) and "event_type" in e}
    assert {"investigation_started", "agent_started", "tool_completed", "guardrail_evaluated", "agent_handoff", "model_advisory_completed", "scorer_completed", "report_completed"} <= evt_types
    for e in events:
        assert e["schema_version"] == "3.0"
        assert e["investigation_id"] == report.id


@pytest.mark.asyncio
async def test_trace_timeout_and_unavailable_advisory():
    req = InvestigationRequest(url="http://icici-reward-points-claim.top/login-kyc", replay_case_id="replay-eval-12")
    report = await orchestrator.run(req)

    t = report.trace
    assert t is not None
    assert t.replay_case_id == "replay-eval-12"

    rep_exec = next(a for a in t.agent_executions if a.agent_id == "reputation")
    assert rep_exec.status == "timed_out"
    rep_tools = [tc for tc in t.tool_calls if tc.agent_id == "reputation"]
    assert len(rep_tools) >= 1
    assert rep_tools[0].status == "timed_out"
    assert rep_tools[0].error_category == "timeout"

    # Model advisory unavailable cleanly; cost_known False and ttft_measured False
    assert t.model_advisory is not None
    assert t.model_advisory.status == "unavailable"
    assert t.model_advisory.actual_provider == "none"
    assert t.model_advisory.cost_usd is None
    assert t.model_advisory.cost_known is False
    assert t.model_advisory.ttft_ms is None
    assert t.model_advisory.ttft_measured is False

    # Other evidence still reached scoring and timed_out reputation was marked excluded downstream
    rep_handoff = next(h for h in t.handoffs if h.producer_agent_id == "reputation" and h.consumer_agent_id == "risk_analysis")
    assert rep_handoff.used_by_downstream is False
    url_handoff = next(h for h in t.handoffs if h.producer_agent_id == "url_analysis" and h.consumer_agent_id == "risk_analysis")
    assert url_handoff.used_by_downstream is True
    assert t.scoring is not None
    assert t.scoring.final_verdict == report.overall_verdict


def test_trace_ownership_persistence_and_reload(monkeypatch):
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", None)
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", None)
    monkeypatch.setattr(
        settings,
        "AMACTI_AUTH_TOKENS",
        "tok-alice:alice-trace:analyst,tok-bob:bob-trace:analyst,tok-admin:admin-trace:admin",
    )
    alice_h = {"Authorization": "Bearer tok-alice"}
    bob_h = {"Authorization": "Bearer tok-bob"}
    admin_h = {"Authorization": "Bearer tok-admin"}

    # Replay cases list works for authenticated analyst
    cases_res = client.get("/api/replays/cases", headers=alice_h)
    assert cases_res.status_code == 200
    assert any(c["case_id"] == "replay-dev-01" for c in cases_res.json())

    # Stream a live WS replay as Alice and verify trace persistence + reload
    ws_events = []
    complete_msg = None
    with client.websocket_connect("/ws/investigate?token=tok-alice") as ws:
        ws.send_json({"url": "http://sbi-kyc-update-alert.xyz/rekyc-login", "replay_case_id": "replay-dev-01", "demo_mode": False})
        while True:
            msg = ws.receive_json()
            ws_events.append(msg)
            if msg.get("type") == "COMPLETE":
                complete_msg = msg
                break

    assert complete_msg is not None
    inv_id = complete_msg["report"]["id"]
    assert any(m.get("type") == "trace_persisted" and m["event"]["payload"]["trace_saved"] is True for m in ws_events)

    # Historical reload as Alice & Admin succeeds; Bob is blocked with 403
    alice_trace = client.get(f"/api/investigations/{inv_id}/trace", headers=alice_h)
    assert alice_trace.status_code == 200
    assert alice_trace.json()["investigation_id"] == inv_id
    assert alice_trace.json()["persistence"]["report_saved"] is True
    assert alice_trace.json()["persistence"]["trace_saved"] is True

    bob_trace = client.get(f"/api/investigations/{inv_id}/trace", headers=bob_h)
    assert bob_trace.status_code == 403

    admin_trace = client.get(f"/api/investigations/{inv_id}/trace", headers=admin_h)
    assert admin_trace.status_code == 200

    assert client.get("/api/investigations/does-not-exist/trace", headers=alice_h).status_code == 404

    # Compare list filtered by replay_case_id is scoped to Alice
    alice_list = client.get("/api/traces?replay_case_id=replay-dev-01", headers=alice_h)
    assert alice_list.status_code == 200
    assert any(r["investigation_id"] == inv_id for r in alice_list.json())
    bob_list = client.get("/api/traces?replay_case_id=replay-dev-01", headers=bob_h)
    assert bob_list.status_code == 200
    assert all(r["investigation_id"] != inv_id for r in bob_list.json())


@pytest.mark.asyncio
async def test_trace_redaction_and_cost_distinction(monkeypatch):
    dirty_url = "https://phish.example/auth?token=supersecret&next=dashboard&api_key=k123&code=9999"
    clean_url = sanitize_trace_url(dirty_url)
    assert "supersecret" not in clean_url
    assert "k123" not in clean_url
    assert "9999" not in clean_url
    assert "next=dashboard" in clean_url

    scrubbed = sanitize_trace_dict({
        "url": dirty_url,
        "system_prompt": "hidden instructions",
        "raw_html": "<html>secret body</html>",
        "private_reasoning": "chain of thought",
        "domain": "phish.example",
    })
    assert "system_prompt" not in scrubbed
    assert "raw_html" not in scrubbed
    assert "private_reasoning" not in scrubbed
    assert "supersecret" not in scrubbed["url"]
    assert scrubbed["domain"] == "phish.example"

    stream_scrubbed = sanitize_stream_value({"prompt": "secret prompt", "dom_text": "full body", "safe": "ok"})
    assert "prompt" not in stream_scrubbed
    assert "dom_text" not in stream_scrubbed
    assert stream_scrubbed["safe"] == "ok"

    # Mocked Gemini returns cost_usd=None / cost_known=False (distinct from $0.00 local)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(model_gateway, "mode", "gemini")

    async def fake_gemini(target_url, domain, evidence_map):
        return {
            "risk_score": 80,
            "overall_verdict": "MALICIOUS",
            "summary": "Mock Gemini advisory",
            "key_iocs": ["brand-spoof"],
            "model_used": "Google Gemini (mock)",
            "is_fallback": False,
            "usage": {"prompt_tokens": 120, "completion_tokens": 45, "total_tokens": 165},
            "cost_usd": None,
            "cost_known": False,
            "ttft_ms": None,
            "ttft_measured": False,
        }, None

    monkeypatch.setattr(model_gateway, "_call_gemini", fake_gemini)
    res_gem = await model_gateway.analyze_threat("https://example.test", "example.test", {}, run_tool_suite=False)
    assert res_gem["actual_provider"] == "gemini"
    assert res_gem["usage"]["total_tokens"] == 165
    assert res_gem["cost_usd"] is None
    assert res_gem["cost_known"] is False
    assert res_gem["ttft_ms"] is None
    assert res_gem["ttft_measured"] is False

    # Partial persistence fallback when report DB save fails retains partial_state_saved=True
    rep = await orchestrator.run(InvestigationRequest(url="https://example.test", replay_case_id="replay-dev-01"))
    db = SessionLocal()
    try:
        saved_row = save_trace_record(db, rep.trace, owner_id="alice-trace", report_saved=False, err="Simulated DB disk error")
        assert saved_row is not None
        assert saved_row.report_saved is False
        assert saved_row.trace_saved is True
        assert saved_row.trace_data["persistence"]["partial_state_saved"] is True
        assert saved_row.trace_data["persistence"]["error"] == "Simulated DB disk error"
    finally:
        db.close()

    # Check migrations list includes 0004_investigation_traces
    assert "0004_investigation_traces" in [v for v, _, _ in MIGRATIONS]
    assert "0004_investigation_traces" in get_applied_migrations()


@pytest.mark.asyncio
async def test_observability_prometheus_langfuse_resilience_and_openrouter(monkeypatch):
    import httpx
    from backend.app.services.telemetry_export import (
        build_langfuse_batch_events,
        build_observability_links,
        export_trace_to_langfuse,
        metrics_registry,
    )

    # 1. Links remain null when disabled/unconfigured
    monkeypatch.setattr(settings, "ENABLE_LANGFUSE_EXPORT", False)
    monkeypatch.setattr(settings, "LANGFUSE_HOST", None)
    monkeypatch.setattr(settings, "GRAFANA_DASHBOARD_URL", None)
    assert build_observability_links("corr-123") == {"langfuse_trace_url": None, "grafana_dashboard_url": None}

    # 2. When configured, links include exact correlation_id
    monkeypatch.setattr(settings, "ENABLE_LANGFUSE_EXPORT", True)
    monkeypatch.setattr(settings, "LANGFUSE_HOST", "https://langfuse.internal")
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-test")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-test")
    monkeypatch.setattr(settings, "GRAFANA_DASHBOARD_URL", "https://grafana.internal/d/amacti-obs-v1")
    links = build_observability_links("corr-abc-99")
    assert links["langfuse_trace_url"] == "https://langfuse.internal/trace/corr-abc-99"
    assert links["grafana_dashboard_url"] == "https://grafana.internal/d/amacti-obs-v1?var-correlation_id=corr-abc-99"

    # 3. Telemetry export failure (Langfuse unreachable) never breaks investigation
    class _FailingClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, *a, **kw):
            raise httpx.ConnectError("Langfuse unreachable")

    monkeypatch.setattr(httpx, "AsyncClient", _FailingClient)
    rep = await orchestrator.run(InvestigationRequest(url="http://sbi-kyc-update-alert.xyz/rekyc-login", replay_case_id="replay-dev-01"))
    assert rep.overall_verdict == "MALICIOUS"
    assert rep.trace is not None

    lf_res = await export_trace_to_langfuse(rep.trace, eval_scores=[{"name": "eval_match", "value": 1.0}])
    assert lf_res["exported"] is False
    batch = build_langfuse_batch_events(rep.trace, eval_scores=[{"name": "eval_match", "value": 1.0}])
    assert any(b["type"] == "trace-create" and b["body"]["id"] == rep.correlation_id for b in batch)
    assert any(b["type"] == "score-create" and b["body"]["name"] == "eval_match" for b in batch)

    # 4. Prometheus /metrics endpoint exposes bounded metrics with zero PII/IDs/URLs
    m_res = client.get("/metrics")
    assert m_res.status_code == 200
    m_txt = m_res.text
    assert "amacti_investigations_total" in m_txt
    assert "amacti_agent_duration_ms_bucket" in m_txt
    assert "amacti_tool_calls_total" in m_txt
    assert "amacti_guardrail_outcomes_total" in m_txt
    assert "amacti_telemetry_export_errors_total" in m_txt
    assert rep.id not in m_txt
    assert "sbi-kyc-update-alert.xyz" not in m_txt
    assert "user_id" not in m_txt

    # 5. OpenRouter adapter returns usage and preserves unknown vs known cost
    class _OpenRouterResp:
        status_code = 200
        def json(self):
            return {
                "choices": [{"message": {"content": json.dumps({"risk_score": 85, "overall_verdict": "MALICIOUS", "summary": "OpenRouter test", "key_iocs": ["brand-spoof"]})}}],
                "usage": {"prompt_tokens": 100, "completion_tokens": 30, "total_tokens": 130, "cost": 0.00012},
            }

    class _OpenRouterClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, *a, **kw): return _OpenRouterResp()

    monkeypatch.setattr(httpx, "AsyncClient", _OpenRouterClient)
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "or-test-key")
    monkeypatch.setattr(model_gateway, "mode", "openrouter")
    or_res = await model_gateway.analyze_threat("https://example.test", "example.test", {}, run_tool_suite=False)
    assert or_res["actual_provider"] == "openrouter"
    assert or_res["usage"]["total_tokens"] == 130
    assert or_res["cost_usd"] == 0.00012
    assert or_res["cost_known"] is True
    assert or_res["ttft_ms"] is None
    assert or_res["ttft_measured"] is False

