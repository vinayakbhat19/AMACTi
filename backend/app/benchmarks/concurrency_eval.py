"""
Deterministic offline concurrency benchmark for AMACTI InvestigationOrchestrator.

Compares sequential execution (`max_concurrent_workers=1`) against bounded concurrent
execution (`max_concurrent_workers=4`) over identical synthetic collector fixtures,
computes overlap from recorded `worker_windows`, reports p50/p95 latencies, request counts,
model synthesis call counts, verdict/score reproducibility, and timeout preservation.

Run directly:
    ./venv/bin/python -m backend.app.benchmarks.concurrency_eval
"""

from __future__ import annotations

import asyncio
import json
import math
from contextlib import contextmanager
from typing import Any, Dict, List, Tuple

from backend.app.models.schemas import AgentEvidence, InvestigationRequest
from backend.app.orchestrator.graph import InvestigationOrchestrator
from backend.app.services.browser_service import browser_service
from backend.app.services.model_gateway import model_gateway


WAVE1_AGENT_DELAYS_S: Dict[str, float] = {
    "url_analysis": 0.025,
    "domain_intel": 0.035,
    "dns_infra": 0.030,
    "reputation": 0.028,
    "threat_intel": 0.026,
    "visual_analysis": 0.032,
}


def compute_percentile(values: List[float], pct: float) -> float:
    """Linear-interpolated percentile (pct in [0, 100]) on non-empty float samples."""
    if not values:
        return 0.0
    ordered = sorted(float(v) for v in values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    rank = (pct / 100.0) * (len(ordered) - 1)
    lo = int(math.floor(rank))
    hi = int(math.ceil(rank))
    if lo == hi:
        return round(ordered[lo], 2)
    frac = rank - lo
    return round(ordered[lo] * (1.0 - frac) + ordered[hi] * frac, 2)


def compute_max_window_overlap(worker_windows: Dict[str, Dict[str, Any]]) -> int:
    """
    Sweep-line interval overlap counter across recorded `[started_offset_ms, ended_offset_ms]`
    worker windows to verify genuine wall-clock concurrency.
    """
    events: List[Tuple[float, int]] = []
    for window in (worker_windows or {}).values():
        start = window.get("started_offset_ms")
        end = window.get("ended_offset_ms")
        if start is None or end is None:
            continue
        start_f = float(start)
        end_f = float(end)
        if end_f <= start_f:
            end_f = start_f + 0.001
        events.append((start_f, 1))
        events.append((end_f, -1))
    # Process closing events before opening events at exact identical timestamps
    events.sort(key=lambda item: (item[0], item[1]))
    active = 0
    peak = 0
    for _, delta in events:
        active += delta
        if active > peak:
            peak = active
    return peak


def _build_fixture_evidence(agent_id: str, agent_name: str, target_url: str, domain: str) -> AgentEvidence:
    fixtures: Dict[str, Dict[str, Any]] = {
        "url_analysis": {
            "verdict": "SUSPICIOUS",
            "risk_score": 68.0,
            "findings": [f"Brand token paired with high-risk TLD on {domain}"],
            "raw_metrics": {"entropy": 3.45, "suspicious_tld": True},
            "provenance": "Observed",
        },
        "domain_intel": {
            "verdict": "MALICIOUS",
            "risk_score": 82.0,
            "findings": ["Newly registered 5-day domain with privacy-shielded registrar"],
            "raw_metrics": {"domain_age_days": 5, "registrar": "Test Privacy Registrar"},
            "provenance": "Observed",
        },
        "dns_infra": {
            "verdict": "SUSPICIOUS",
            "risk_score": 60.0,
            "findings": ["Short-lived TLS certificate hosted on autonomous AS14061"],
            "raw_metrics": {"primary_ip": "198.51.100.42", "asn": "AS14061", "has_tls": True, "cert_age_days": 4},
            "provenance": "Observed",
        },
        "reputation": {
            "verdict": "MALICIOUS",
            "risk_score": 80.0,
            "findings": ["3 deterministic fixture engines flagged credential phishing"],
            "raw_metrics": {"malicious_votes": 3, "suspicious_votes": 1, "feed_source": "fixture"},
            "provenance": "Observed",
        },
        "threat_intel": {
            "verdict": "BENIGN",
            "risk_score": 15.0,
            "findings": ["No historical ransomware signature match on fixture feed"],
            "raw_metrics": {"matched_families": []},
            "provenance": "Observed",
        },
        "visual_analysis": {
            "verdict": "SUSPICIOUS",
            "risk_score": 74.0,
            "findings": [f"Credential login form mismatch against SBI lure patterns on {target_url}"],
            "raw_metrics": {"detected_brand": "SBI", "credential_form_detected": True},
            "provenance": "Observed",
        },
    }
    spec = fixtures[agent_id]
    return AgentEvidence(
        agent_id=agent_id,
        agent_name=agent_name,
        verdict=spec["verdict"],
        risk_score=spec["risk_score"],
        confidence=None,
        findings=spec["findings"],
        raw_metrics=spec["raw_metrics"],
        provenance=spec["provenance"],
    )


@contextmanager
def _patched_deterministic_env(
    orch: InvestigationOrchestrator,
    call_counts: Dict[str, int],
    model_calls: Dict[str, int],
    timeout_agent_id: str | None = None,
):
    """Temporarily replace external/network collectors, browser, memory & gateway on an orchestrator."""
    saved_agent_methods: List[Tuple[Any, str, Any]] = []
    orig_capture = browser_service.capture_page_and_dom
    orig_gw = model_gateway.analyze_threat

    def _patch(obj: Any, attr: str, fn: Any) -> None:
        saved_agent_methods.append((obj, attr, getattr(obj, attr)))
        setattr(obj, attr, fn)

    wave1_map = {
        "url_analysis": orch.url_agent,
        "domain_intel": orch.domain_agent,
        "dns_infra": orch.dns_agent,
        "reputation": orch.reputation_agent,
        "threat_intel": orch.threat_intel_agent,
        "visual_analysis": orch.visual_agent,
    }

    for agent_id, agent_obj in wave1_map.items():
        delay_s = WAVE1_AGENT_DELAYS_S[agent_id]

        async def _fixture_analyze(
            u: str,
            d: str,
            ctx: Dict[str, Any],
            _aid: str = agent_id,
            _aname: str = agent_obj.agent_name,
            _delay: float = delay_s,
        ) -> AgentEvidence:
            call_counts[_aid] = call_counts.get(_aid, 0) + 1
            if timeout_agent_id == _aid:
                await asyncio.sleep(0.5)
            else:
                await asyncio.sleep(_delay)
            return _build_fixture_evidence(_aid, _aname, u, d)

        _patch(agent_obj, "analyze", _fixture_analyze)

    async def _fixture_memory(u: str, d: str, ctx: Dict[str, Any]) -> AgentEvidence:
        call_counts["episodic_memory"] = call_counts.get("episodic_memory", 0) + 1
        await asyncio.sleep(0.004)
        return AgentEvidence(
            agent_id="episodic_memory",
            agent_name=orch.memory_agent.agent_name,
            verdict="BENIGN",
            risk_score=10.0,
            confidence=None,
            findings=["Fixture episodic lookup: 1 related cluster match"],
            raw_metrics={"matches": 1},
            provenance="Observed",
        )

    _patch(orch.memory_agent, "analyze", _fixture_memory)

    async def _fixture_browser(url: str, inv_id: str) -> Dict[str, Any]:
        call_counts["browser_capture"] = call_counts.get("browser_capture", 0) + 1
        await asyncio.sleep(0.008)
        return {
            "data_uri": "",
            "dom_data": {
                "load_status": "FIXTURE",
                "title": "SBI Verify Benchmark Fixture",
                "has_login_form": True,
                "password_fields": 1,
            },
        }

    async def _fixture_gateway(
        target_url: str,
        domain: str,
        evidence_map: Dict[str, Any],
        investigation_id: str | None = None,
        demo_mode: bool = False,
        run_tool_suite: bool = True,
    ) -> Dict[str, Any]:
        model_calls["count"] += 1
        await asyncio.sleep(0.005)
        return {
            "selected_mode": "auto",
            "selected_provider": "gemini",
            "actual_provider": "gemini",
            "model_used": "Benchmark Mock Gemini",
            "status": "completed",
            "provenance": "Inferred",
            "gateway_latency_ms": 5.0,
            "failure_reason": None,
            "fallback_outcome": "primary_succeeded",
            "outputs_provided": ["advisory_summary", "advisory_verdict", "key_iocs"],
            "affects_verdict": False,
            "overall_verdict": "MALICIOUS",
            "risk_score": 78,
            "summary": "Single primary advisory synthesis from fixture evidence.",
            "fallback_unavailable": False,
        }

    browser_service.capture_page_and_dom = _fixture_browser
    model_gateway.analyze_threat = _fixture_gateway
    try:
        yield
    finally:
        browser_service.capture_page_and_dom = orig_capture
        model_gateway.analyze_threat = orig_gw
        for obj, attr, orig_val in reversed(saved_agent_methods):
            setattr(obj, attr, orig_val)


async def run_concurrency_benchmark(iterations: int = 8) -> Dict[str, Any]:
    """
    Execute identical offline fixture runs sequentially (worker_limit=1) vs concurrently
    (worker_limit=4), plus a controlled per-tool timeout check.
    """
    target_url = "https://sbi-kyc-update.xyz/verify"

    async def _run_batch(worker_limit: int) -> Dict[str, Any]:
        durations_ms: List[float] = []
        observed_peaks: List[int] = []
        interval_peaks: List[int] = []
        verdicts: List[str] = []
        scores: List[int] = []
        model_counts_per_run: List[int] = []
        sample_windows: Dict[str, Any] = {}
        call_counts: Dict[str, int] = {}
        model_calls = {"count": 0}

        orch = InvestigationOrchestrator()
        with _patched_deterministic_env(orch, call_counts, model_calls):
            for idx in range(iterations):
                report = await orch.run(
                    InvestigationRequest(url=target_url, demo_mode=False),
                    max_concurrent_workers=worker_limit,
                    tool_timeout_seconds=2.0,
                    investigation_timeout_seconds=10.0,
                )
                plan = report.telemetry["execution_plan"]
                durations_ms.append(float(report.telemetry["total_duration_ms"]))
                observed_peaks.append(int(plan["max_concurrent_observed"]))
                interval_peaks.append(compute_max_window_overlap(plan["worker_windows"]))
                verdicts.append(report.overall_verdict)
                scores.append(int(report.risk_score))
                model_counts_per_run.append(int(plan.get("model_call_count", 0)))
                if idx == 0:
                    sample_windows = plan["worker_windows"]

        expected_worker_calls = {aid: iterations for aid in [*WAVE1_AGENT_DELAYS_S.keys(), "episodic_memory", "browser_capture"]}
        return {
            "worker_limit": worker_limit,
            "iterations": iterations,
            "p50_ms": compute_percentile(durations_ms, 50),
            "p95_ms": compute_percentile(durations_ms, 95),
            "min_ms": round(min(durations_ms), 2),
            "max_ms": round(max(durations_ms), 2),
            "max_concurrent_observed": max(observed_peaks),
            "max_interval_overlap": max(interval_peaks),
            "request_counts": call_counts,
            "exact_once_per_worker": all(call_counts.get(k) == v for k, v in expected_worker_calls.items()),
            "total_model_calls": model_calls["count"],
            "max_model_calls_per_run": max(model_counts_per_run),
            "verdicts": list(set(verdicts)),
            "scores": list(set(scores)),
            "sample_worker_windows": sample_windows,
        }

    sequential = await _run_batch(worker_limit=1)
    concurrent = await _run_batch(worker_limit=4)

    # Timeout preservation scenario under concurrent worker_limit=4
    timeout_calls: Dict[str, int] = {}
    timeout_model_calls = {"count": 0}
    timeout_orch = InvestigationOrchestrator()
    with _patched_deterministic_env(timeout_orch, timeout_calls, timeout_model_calls, timeout_agent_id="reputation"):
        timeout_report = await timeout_orch.run(
            InvestigationRequest(url=target_url, demo_mode=False),
            max_concurrent_workers=4,
            tool_timeout_seconds=0.08,
            investigation_timeout_seconds=5.0,
        )

    speedup_ratio = (
        round(sequential["p50_ms"] / concurrent["p50_ms"], 2)
        if concurrent["p50_ms"] > 0
        else 0.0
    )
    return {
        "target_url": target_url,
        "sequential": sequential,
        "concurrent": concurrent,
        "comparison": {
            "speedup_ratio_p50": speedup_ratio,
            "concurrent_faster_p50": concurrent["p50_ms"] < sequential["p50_ms"],
            "overlap_verified": concurrent["max_interval_overlap"] >= 2 and sequential["max_interval_overlap"] == 1,
            "verdicts_identical": sequential["verdicts"] == concurrent["verdicts"] and len(concurrent["verdicts"]) == 1,
            "scores_identical": sequential["scores"] == concurrent["scores"] and len(concurrent["scores"]) == 1,
        },
        "timeout_behavior": {
            "timed_out_agent": "reputation",
            "reputation_status": timeout_report.agent_evidence["reputation"].status,
            "completed_wave1_agents": [
                k for k in WAVE1_AGENT_DELAYS_S if timeout_report.agent_evidence[k].status == "completed"
            ],
            "investigation_timed_out": timeout_report.telemetry["execution_plan"]["investigation_timed_out"],
            "overall_verdict": timeout_report.overall_verdict,
            "risk_score": timeout_report.risk_score,
        },
    }


if __name__ == "__main__":
    summary = asyncio.run(run_concurrency_benchmark(iterations=8))
    print(json.dumps(summary, indent=2))
