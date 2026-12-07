import json
import sys
import types
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.config import settings
from backend.app.models.schemas import InvestigationRequest
from backend.app.orchestrator.graph import orchestrator
from backend.app.services.model_gateway import model_gateway
from backend.app.services.stream_events import build_stream_event
from backend.app.services.telemetry_export import build_langfuse_batch_events
from backend.app.services.trace_service import TraceCollector


@pytest.fixture
def auth_tokens(monkeypatch):
    monkeypatch.setattr(settings, "AMACTI_API_TOKEN", "analyst-test-secret-001")
    monkeypatch.setattr(settings, "AMACTI_ADMIN_TOKEN", "admin-test-secret-999")
    monkeypatch.setattr(settings, "AMACTI_AUTH_TOKENS", None)
    return {
        "analyst": {"Authorization": "Bearer analyst-test-secret-001"},
        "admin": {"Authorization": "Bearer admin-test-secret-999"},
    }


def test_admin_boundary_and_gemini_key_status(auth_tokens, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    model_gateway.stats["gemini_verified"] = False
    model_gateway.stats["last_gemini_status"] = "unconfigured"

    fake_key = "AIzaSyFakeKeyForTesting1234567890"
    with TestClient(app) as client:
        # Ordinary user cannot update provider settings or access admin gateway endpoints
        r_key = client.post("/api/gateway/gemini/key", headers=auth_tokens["analyst"], json={"api_key": fake_key})
        assert r_key.status_code == 403
        r_sw = client.post("/api/gateway/switch", headers=auth_tokens["analyst"], json={"mode": "gemini"})
        assert r_sw.status_code == 403
        r_ol = client.get("/api/gateway/ollama/models", headers=auth_tokens["analyst"])
        assert r_ol.status_code == 403
        r_tv = client.post("/api/gateway/tool-verify", headers=auth_tokens["analyst"], json={"url": "https://example.com"})
        assert r_tv.status_code == 403

        # Admin sets fake key -> Configured (Unverified), never echoed
        r_ok = client.post("/api/gateway/gemini/key", headers=auth_tokens["admin"], json={"api_key": fake_key})
        assert r_ok.status_code == 200
        body = r_ok.json()
        assert body["gemini_configured"] is True
        assert fake_key not in json.dumps(body)

        r_metrics = client.get("/api/gateway/metrics", headers=auth_tokens["admin"])
        assert r_metrics.status_code == 200
        metrics = r_metrics.json()
        assert metrics["gemini_configured"] is True
        assert metrics["gemini_verified"] is False
        assert metrics["gemini_status"] == "configured_unverified"
        assert fake_key not in json.dumps(metrics)
        assert "admin-test-secret-999" not in json.dumps(metrics)


@pytest.mark.asyncio
async def test_mocked_gemini_dispatch_and_zero_call_guards(monkeypatch):
    fake_key = "AIzaSyFakeMockedDispatch123456789"
    calls = []

    class _FakeResponse:
        content = json.dumps({
            "risk_score": 88,
            "overall_verdict": "MALICIOUS",
            "summary": "Mocked Gemini detected phishing impersonation.",
            "key_iocs": ["mock-phish.example"],
        })
        usage_metadata = {"input_tokens": 120, "output_tokens": 45, "total_tokens": 165}

    class _FakeChatGoogleGenerativeAI:
        def __init__(self, model=None, temperature=None, google_api_key=None):
            calls.append({"model": model, "google_api_key": google_api_key})

        async def ainvoke(self, messages):
            return _FakeResponse()

    fake_genai_mod = types.ModuleType("langchain_google_genai")
    fake_genai_mod.ChatGoogleGenerativeAI = _FakeChatGoogleGenerativeAI
    fake_msgs_mod = types.ModuleType("langchain_core.messages")
    fake_msgs_mod.HumanMessage = lambda content: ("human", content)
    fake_msgs_mod.SystemMessage = lambda content: ("system", content)

    monkeypatch.setitem(sys.modules, "langchain_google_genai", fake_genai_mod)
    monkeypatch.setitem(sys.modules, "langchain_core.messages", fake_msgs_mod)

    orig_mode = model_gateway.mode
    orig_key = settings.GEMINI_API_KEY
    try:
        # 1. Missing key -> zero provider calls
        settings.GEMINI_API_KEY = None
        model_gateway.mode = "gemini"
        res_missing = await model_gateway.analyze_threat(
            "https://phish.example/login", "phish.example", {}, investigation_id="inv-missing", run_tool_suite=False
        )
        assert len(calls) == 0
        assert res_missing["dispatched"] is False
        assert res_missing["response_status"] == "not_dispatched"

        # 2. Blocked by heuristic mode even with key -> zero provider calls
        settings.GEMINI_API_KEY = fake_key
        model_gateway.mode = "heuristic"
        res_blocked = await model_gateway.analyze_threat(
            "https://phish.example/login", "phish.example", {}, investigation_id="inv-heuristic", run_tool_suite=False
        )
        assert len(calls) == 0
        assert res_blocked["dispatched"] is False
        assert res_blocked["response_status"] == "heuristic_local"

        # 3. Authorized gemini mode with fake key -> reaches mocked Gemini client
        model_gateway.mode = "gemini"
        res_ok = await model_gateway.analyze_threat(
            "https://phish.example/login", "phish.example", {}, investigation_id="inv-ok", run_tool_suite=False
        )
        assert len(calls) == 1
        assert calls[0]["google_api_key"] == fake_key
        assert res_ok["actual_provider"] == "gemini"
        assert res_ok["dispatched"] is True
        assert res_ok["response_status"] == "ok"
        assert res_ok["gateway_latency_ms"] >= 0.0
        assert res_ok["usage"] == {"prompt_tokens": 120, "completion_tokens": 45, "total_tokens": 165}
        assert model_gateway.get_monitoring_metrics()["gemini_verified"] is True
    finally:
        model_gateway.mode = orig_mode
        settings.GEMINI_API_KEY = orig_key


@pytest.mark.asyncio
async def test_replay_tool_execution_kinds_and_error_redaction(auth_tokens, monkeypatch):
    fake_gemini_leak = "AIzaSyFakeLeak999988887777"
    fake_admin_leak = auth_tokens["admin"]["Authorization"]
    fake_or_leak = "sk-or-v1-fake-openrouter-secret-123"
    monkeypatch.setattr(settings, "GEMINI_API_KEY", fake_gemini_leak)

    # Mock Gemini client that raises an error containing raw secrets
    class _FailingChatGoogleGenerativeAI:
        def __init__(self, model=None, temperature=None, google_api_key=None):
            pass

        async def ainvoke(self, messages):
            raise RuntimeError(f"400 Bad Request for ?key={fake_gemini_leak} {fake_admin_leak} {fake_or_leak}")

    fake_genai_mod = types.ModuleType("langchain_google_genai")
    fake_genai_mod.ChatGoogleGenerativeAI = _FailingChatGoogleGenerativeAI
    fake_msgs_mod = types.ModuleType("langchain_core.messages")
    fake_msgs_mod.HumanMessage = lambda content: ("human", content)
    fake_msgs_mod.SystemMessage = lambda content: ("system", content)
    monkeypatch.setitem(sys.modules, "langchain_google_genai", fake_genai_mod)
    monkeypatch.setitem(sys.modules, "langchain_core.messages", fake_msgs_mod)

    orig_mode = model_gateway.mode
    try:
        model_gateway.mode = "gemini"
        res_err = await model_gateway.analyze_threat(
            "https://leak-test.example/login", "leak-test.example", {}, investigation_id="inv-leak", run_tool_suite=False
        )
        assert res_err["dispatched"] is True
        assert res_err["response_status"] == "error"
        dumped_err = json.dumps(res_err)
        assert fake_gemini_leak not in dumped_err
        assert "admin-test-secret-999" not in dumped_err
        assert fake_or_leak not in dumped_err
        assert "[REDACTED]" in dumped_err
    finally:
        model_gateway.mode = orig_mode

    # Verify TraceCollector, WS events, and Langfuse payload redact error-path secrets
    tc = TraceCollector(
        investigation_id="inv-redact-1",
        target_url=f"https://evil.example/login?token={fake_admin_leak}&api_key={fake_gemini_leak}",
        domain="evil.example",
        started_perf=0.0,
        activity_mode="replay",
    )
    tc.record_tool_call(
        agent_id="domain_intel",
        agent_name="Domain Inspector",
        tool_name="rdap_domain_lookup",
        policy_decision="block",
        status="unavailable",
        error_category="error",
        error_summary=f"Blocked error with {fake_gemini_leak} and {fake_admin_leak}",
    )
    trace_obj = tc.build_trace(
        overall_verdict="SUSPICIOUS",
        risk_score=55,
        risk_tier="MEDIUM",
        evidence_sufficiency={"sufficient": True},
        elapsed_ms=12.0,
    )
    trace_json = trace_obj.model_dump_json()
    assert fake_gemini_leak not in trace_json
    assert "admin-test-secret-999" not in trace_json
    assert trace_obj.tool_calls[0].execution_kind == "block"

    ws_ev = build_stream_event(
        event_type="tool_failed",
        investigation_id="inv-redact-1",
        seq=1,
        message=f"Failed with {fake_gemini_leak} and {fake_admin_leak}",
        payload={"error": f"Upstream {fake_or_leak}"},
    )
    ws_json = json.dumps(ws_ev)
    assert fake_gemini_leak not in ws_json
    assert "admin-test-secret-999" not in ws_json
    assert fake_or_leak not in ws_json

    lf_json = json.dumps(build_langfuse_batch_events(trace_obj))
    assert fake_gemini_leak not in lf_json
    assert "admin-test-secret-999" not in lf_json

    # Verify offline replay distinguishes local, replay, block, skip, timeout
    report = await orchestrator.run(
        InvestigationRequest(
            url="http://icici-reward-points-claim.top/login-kyc",
            replay_case_id="replay-eval-12",
            demo_mode=False,
        )
    )
    kinds = {t.tool_name: t.execution_kind for t in report.trace.tool_calls}
    assert kinds.get("url_lexical_analyzer") == "local"
    assert kinds.get("typosquat_levenshtein") == "local"
    assert kinds.get("dns_delegation_check") == "replay"
    assert kinds.get("rdap_domain_lookup") == "block"
    assert kinds.get("virustotal_reputation_feed") == "timeout"
    assert kinds.get("neo4j_episodic_graph") == "skip"
