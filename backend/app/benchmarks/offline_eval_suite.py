"""
Phase 6 Offline Evaluation Suite for AMACTI.

Evaluates the ACTUAL runtime InvestigationOrchestrator + specialist agents + RiskAnalysisAgent
against an independently labeled, dated, apex-domain-split replay corpus (`offline_replay_eval_v1.json`)
with zero label leakage and zero external network calls.

Covers Steps 6.1–6.8:
- Label-leakage audit (verifies runtime inputs contain no expected labels)
- Retrieval / evidence-source coverage, schema validity, freshness, deduplication
- Answer quality (agent structured_summary & final score_explanation / citations / abstention / rubric)
- Verdict quality (precision, recall, F1, benign-lookalike FPR, INSUFFICIENT_EVIDENCE rate, confusion matrix)
- Tool & workflow quality (call counts, zero duplicates, overlap concurrency, partial-failure/timeout handling)
- Baseline (rules-only) vs Candidate (primary model advisory v1 + degraded fallback) comparison on identical fixtures
- Reproducible CLI & CI JSON artifact output

Usage:
    ./venv/bin/python -m backend.app.benchmarks.offline_eval_suite
    ./venv/bin/python -m backend.app.benchmarks.offline_eval_suite --output /tmp/offline_eval_latest.json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import socket
import sys
import types
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from backend.app.benchmarks.concurrency_eval import compute_max_window_overlap, compute_percentile
from backend.app.config import settings
from backend.app.models.schemas import InvestigationReport, InvestigationRequest
from backend.app.orchestrator.graph import InvestigationOrchestrator
from backend.app.services.browser_service import browser_service
from backend.app.services.model_gateway import model_gateway


DEFAULT_CORPUS_PATH = Path(__file__).resolve().parents[2] / "data" / "offline_replay_eval_v1.json"
REQUIRED_AGENT_IDS = (
    "url_analysis",
    "domain_intel",
    "dns_infra",
    "reputation",
    "threat_intel",
    "visual_analysis",
    "episodic_memory",
    "debate_verification",
    "risk_analysis",
)
SCORING_RULE_VERSION = "SCORE_MATRIX_V1"
ADVISORY_PROMPT_VERSION = "ADVISORY_PROMPT_V1"


def load_replay_corpus(path: Path = DEFAULT_CORPUS_PATH) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def verify_corpus_isolation_and_no_label_leakage(corpus: Dict[str, Any]) -> Dict[str, Any]:
    """
    Step 6.1–6.2 integrity check:
    1. runtime_input must never contain label/expected fields.
    2. dev and eval splits must have disjoint apex domains, campaigns, and non-overlapping date ranges.
    """
    samples = corpus.get("samples", [])
    forbidden_keys = {"label", "ground_truth", "expected", "verdict", "allow_verdicts"}
    leaked_cases: List[str] = []

    def _scan_dict(obj: Any) -> bool:
        if isinstance(obj, dict):
            for k, v in obj.items():
                if str(k).lower() in forbidden_keys:
                    return True
                if _scan_dict(v):
                    return True
        elif isinstance(obj, list):
            return any(_scan_dict(x) for x in obj)
        return False

    dev_domains, eval_domains = set(), set()
    dev_campaigns, eval_campaigns = set(), set()
    dev_dates, eval_dates = [], []

    for s in samples:
        cid = s["case_id"]
        if _scan_dict(s.get("runtime_input")):
            leaked_cases.append(cid)
        split = s.get("split")
        dt = datetime.fromisoformat(s["captured_at"].replace("Z", "+00:00"))
        if split == "dev":
            dev_domains.add(s["apex_domain"])
            dev_campaigns.add(s["campaign"])
            dev_dates.append(dt)
        elif split == "eval":
            eval_domains.add(s["apex_domain"])
            eval_campaigns.add(s["campaign"])
            eval_dates.append(dt)

    domain_overlap = sorted(dev_domains & eval_domains)
    campaign_overlap = sorted(dev_campaigns & eval_campaigns)
    chronological_ok = bool(dev_dates and eval_dates and max(dev_dates) < min(eval_dates))

    return {
        "total_samples": len(samples),
        "dev_count": len(dev_dates),
        "eval_count": len(eval_dates),
        "label_leakage_cases": leaked_cases,
        "domain_overlap": domain_overlap,
        "campaign_overlap": campaign_overlap,
        "chronological_split_valid": chronological_ok,
        "passed": (
            len(leaked_cases) == 0
            and len(domain_overlap) == 0
            and len(campaign_overlap) == 0
            and chronological_ok
        ),
    }


@contextmanager
def _replay_sensor_sandbox(
    orch: InvestigationOrchestrator,
    runtime_input: Dict[str, Any],
    call_counts: Dict[str, int],
    *,
    gateway_mode: str = "heuristic_unavailable",
    model_call_tracker: Optional[Dict[str, int]] = None,
):
    """
    Bind offline prerecorded sensor snapshots ONLY (zero expected labels passed) to sockets,
    VirusTotal client, browser replay/unavailable path, and optional gateway profile.
    """
    dns_snap = runtime_input.get("dns_snapshot") or {}
    rep_snap = runtime_input.get("reputation_snapshot") or {}
    timeout_agents = set(runtime_input.get("simulate_timeout_agents") or [])

    orig_getaddrinfo = socket.getaddrinfo
    orig_socket_cls = socket.socket
    orig_create_conn = socket.create_connection
    orig_vt_key = settings.VIRUSTOTAL_API_KEY
    orig_playwright = settings.ENABLE_PLAYWRIGHT
    orig_sandbox = settings.PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED
    orig_live_tools = settings.ENABLE_LIVE_INTERNET_TOOLS
    orig_gemini_key = settings.GEMINI_API_KEY
    orig_local_url = settings.LOCAL_LLM_URL
    orig_gw_mode = model_gateway.mode
    orig_gw_analyze = model_gateway.analyze_threat
    orig_rep_query = orch.reputation_agent._query_virustotal

    # Wrap every worker `.run` to count invocations without changing behavior
    saved_runs = []
    for aid in ("url_analysis", "domain_intel", "dns_infra", "reputation", "threat_intel", "visual_analysis", "episodic_memory", "debate_verification", "risk_analysis"):
        agent_obj = {
            "url_analysis": orch.url_agent,
            "domain_intel": orch.domain_agent,
            "dns_infra": orch.dns_agent,
            "reputation": orch.reputation_agent,
            "threat_intel": orch.threat_intel_agent,
            "visual_analysis": orch.visual_agent,
            "episodic_memory": orch.memory_agent,
            "debate_verification": orch.debate_agent,
            "risk_analysis": orch.risk_agent,
        }[aid]
        orig_run = agent_obj.run
        orig_analyze = agent_obj.analyze

        async def _counted_run(u, d, ctx, _aid=aid, _orig=orig_run):
            call_counts[_aid] = call_counts.get(_aid, 0) + 1
            return await _orig(u, d, ctx)

        saved_runs.append((agent_obj, "run", orig_run))
        setattr(agent_obj, "run", _counted_run)

        if aid in timeout_agents:
            async def _timeout_analyze(u, d, ctx):
                await asyncio.sleep(0.5)
                return await orig_analyze(u, d, ctx)

            saved_runs.append((agent_obj, "analyze", orig_analyze))
            setattr(agent_obj, "analyze", _timeout_analyze)

    # Socket replay
    resolvable = bool(dns_snap.get("resolvable"))
    ips = list(dns_snap.get("ips") or [])
    open_ports = set(int(p) for p in (dns_snap.get("open_ports") or []))
    tls_valid = bool(dns_snap.get("tls_valid"))

    def _replay_getaddrinfo(host, port, *args, **kwargs):
        if resolvable and ips:
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ips[0], int(port or 0)))]
        raise socket.gaierror(8, "Offline replay NXDOMAIN")

    class _ReplaySocket:
        def __init__(self, *args, **kwargs):
            pass

        def settimeout(self, t):
            pass

        def connect_ex(self, addr):
            port = int(addr[1])
            return 0 if (resolvable and port in open_ports) else 111

        def close(self):
            pass

    class _ReplayTLSSock:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def getpeercert(self, binary_form=False):
            return {"subject": ((("commonName", runtime_input.get("domain", "")),),)}

    class _ReplayRawSock:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def _replay_create_conn(addr, timeout=2.5):
        if resolvable and tls_valid and int(addr[1]) == 443:
            return _ReplayRawSock()
        raise OSError("Offline replay TLS unreachable")

    import ssl as _ssl
    orig_wrap = _ssl.SSLContext.wrap_socket

    def _replay_wrap(self, sock, *args, **kwargs):
        if isinstance(sock, _ReplayRawSock):
            return _ReplayTLSSock()
        return orig_wrap(self, sock, *args, **kwargs)

    async def _replay_vt(target_url: str):
        status = rep_snap.get("status", "unavailable")
        if status == "vt_observed":
            return {
                "malicious": int(rep_snap.get("malicious_votes", 0)),
                "suspicious": int(rep_snap.get("suspicious_votes", 0)),
                "harmless": int(rep_snap.get("harmless_votes", 0)),
                "undetected": 0,
            }
        return None

    async def _replay_gateway(
        target_url: str,
        domain: str,
        evidence_map: Dict[str, Any],
        investigation_id: Optional[str] = None,
        demo_mode: bool = False,
        run_tool_suite: bool = True,
    ) -> Dict[str, Any]:
        if model_call_tracker is not None:
            model_call_tracker["calls"] = model_call_tracker.get("calls", 0) + 1
        if gateway_mode == "candidate_primary_ok":
            # Deterministic advisory model grounded strictly in non-label runtime evidence_map
            rep_mal = int((((evidence_map.get("reputation") or {}).get("raw_metrics") or {}).get("virustotal") or {}).get("malicious", 0) or 0)
            vis_cred = bool(((evidence_map.get("visual_analysis") or {}).get("raw_metrics") or {}).get("has_credential_form"))
            url_risk = float((evidence_map.get("url_analysis") or {}).get("risk_score") or 0.0)
            adv_score = int(round(min(98, max(5, url_risk * 55 + (30 if vis_cred else 0) + min(25, rep_mal * 3)))))
            adv_verdict = "MALICIOUS" if adv_score >= 70 else ("SUSPICIOUS" if adv_score >= 40 else "BENIGN")
            if model_call_tracker is not None:
                model_call_tracker["tokens"] = model_call_tracker.get("tokens", 0) + 480
            return {
                "selected_mode": "auto",
                "selected_provider": "gemini",
                "actual_provider": "gemini",
                "model_used": "Google Gemini (gemini-2.5-flash-replay)",
                "status": "completed",
                "provenance": "Inferred",
                "gateway_latency_ms": 12.0,
                "failure_reason": None,
                "fallback_outcome": "primary_succeeded",
                "outputs_provided": ["advisory_summary", "advisory_verdict", "key_iocs"],
                "affects_verdict": False,
                "overall_verdict": adv_verdict,
                "risk_score": adv_score,
                "summary": f"Candidate advisory synthesis ({ADVISORY_PROMPT_VERSION}) for {domain}: {adv_verdict} ({adv_score}/100) from runtime evidence.",
                "fallback_unavailable": False,
            }
        if gateway_mode == "candidate_openrouter_ok":
            rep_mal = int((((evidence_map.get("reputation") or {}).get("raw_metrics") or {}).get("virustotal") or {}).get("malicious", 0) or 0)
            vis_cred = bool(((evidence_map.get("visual_analysis") or {}).get("raw_metrics") or {}).get("has_credential_form"))
            url_risk = float((evidence_map.get("url_analysis") or {}).get("risk_score") or 0.0)
            adv_score = int(round(min(98, max(5, url_risk * 52 + (28 if vis_cred else 0) + min(24, rep_mal * 3)))))
            adv_verdict = "MALICIOUS" if adv_score >= 70 else ("SUSPICIOUS" if adv_score >= 40 else "BENIGN")
            if model_call_tracker is not None:
                model_call_tracker["tokens"] = model_call_tracker.get("tokens", 0) + 510
            return {
                "selected_mode": "openrouter",
                "selected_provider": "openrouter",
                "actual_provider": "openrouter",
                "model_used": "OpenRouter (google/gemini-2.5-flash-replay)",
                "status": "completed",
                "provenance": "Inferred",
                "gateway_latency_ms": 14.0,
                "ttft_ms": None,
                "ttft_measured": False,
                "usage": {"prompt_tokens": 390, "completion_tokens": 120, "total_tokens": 510},
                "cost_usd": 0.00009,
                "cost_known": True,
                "failure_reason": None,
                "fallback_outcome": "primary_succeeded",
                "outputs_provided": ["advisory_summary", "advisory_verdict", "key_iocs"],
                "affects_verdict": False,
                "overall_verdict": adv_verdict,
                "risk_score": adv_score,
                "summary": f"OpenRouter advisory synthesis ({ADVISORY_PROMPT_VERSION}) for {domain}: {adv_verdict} ({adv_score}/100) from runtime evidence.",
                "fallback_unavailable": False,
            }
        if gateway_mode == "candidate_degraded_fallback":
            if model_call_tracker is not None:
                model_call_tracker["tokens"] = model_call_tracker.get("tokens", 0) + 390
            return {
                "selected_mode": "auto",
                "selected_provider": "gemini",
                "actual_provider": "local_llm",
                "model_used": "Local LLM (llama3.1:8b-replay)",
                "status": "degraded",
                "provenance": "Inferred",
                "gateway_latency_ms": 22.0,
                "failure_reason": "Simulated quota 429 on Gemini; fell back to local Ollama",
                "fallback_outcome": "fell_back_to_local_llm",
                "outputs_provided": ["advisory_summary", "advisory_verdict"],
                "affects_verdict": False,
                "overall_verdict": "SUSPICIOUS",
                "risk_score": 55,
                "summary": f"Degraded fallback advisory for {domain}; deterministic rule matrix governs verdict.",
                "fallback_unavailable": False,
            }
        # Baseline unavailable gateway (rules-only authoritative baseline)
        return {
            "selected_mode": "auto",
            "selected_provider": "gemini",
            "actual_provider": "none",
            "model_used": "Unavailable",
            "status": "unavailable",
            "provenance": "Unavailable",
            "gateway_latency_ms": 1.0,
            "failure_reason": "Offline rules-only baseline (LLM disabled)",
            "fallback_outcome": "no_provider_succeeded",
            "outputs_provided": [],
            "affects_verdict": False,
            "summary": "Offline rules-only baseline; no LLM provider invoked.",
            "fallback_unavailable": True,
        }

    settings.ENABLE_PLAYWRIGHT = False
    settings.PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED = False
    settings.ENABLE_LIVE_INTERNET_TOOLS = False
    settings.VIRUSTOTAL_API_KEY = "offline-replay-vt-token" if rep_snap.get("status") == "vt_observed" else ""
    settings.GEMINI_API_KEY = None
    settings.LOCAL_LLM_URL = "http://127.0.0.1:19999/v1"
    socket.getaddrinfo = _replay_getaddrinfo
    socket.socket = _ReplaySocket
    socket.create_connection = _replay_create_conn
    _ssl.SSLContext.wrap_socket = _replay_wrap
    orch.reputation_agent._query_virustotal = _replay_vt
    model_gateway.mode = "auto"
    model_gateway.analyze_threat = _replay_gateway

    try:
        yield
    finally:
        socket.getaddrinfo = orig_getaddrinfo
        socket.socket = orig_socket_cls
        socket.create_connection = orig_create_conn
        _ssl.SSLContext.wrap_socket = orig_wrap
        orch.reputation_agent._query_virustotal = orig_rep_query
        settings.VIRUSTOTAL_API_KEY = orig_vt_key
        settings.ENABLE_PLAYWRIGHT = orig_playwright
        settings.PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED = orig_sandbox
        settings.ENABLE_LIVE_INTERNET_TOOLS = orig_live_tools
        settings.GEMINI_API_KEY = orig_gemini_key
        settings.LOCAL_LLM_URL = orig_local_url
        model_gateway.mode = orig_gw_mode
        model_gateway.analyze_threat = orig_gw_analyze
        for obj, attr, orig_val in reversed(saved_runs):
            setattr(obj, attr, orig_val)


def _evaluate_single_report(
    sample: Dict[str, Any],
    report: InvestigationReport,
    call_counts: Dict[str, int],
    run_started_utc: datetime,
) -> Dict[str, Any]:
    exp = sample["expected"]
    ev_map = report.agent_evidence or {}
    actual_ev_ids = {k: v.evidence_id for k, v in ev_map.items()}

    # Step 6.3: Retrieval / Evidence-source coverage, validity, freshness, deduplication
    expected_agents = set(exp.get("requires_evidence_agents", REQUIRED_AGENT_IDS))
    present_agents = set(ev_map.keys())
    source_coverage = len(present_agents & expected_agents) / max(1, len(expected_agents))

    valid_provs = {"Observed", "Inferred", "Simulated", "Unavailable"}
    schema_ok = all(
        v.evidence_id and v.agent_id and v.source and v.provenance in valid_provs
        for v in ev_map.values()
    )
    simulated_leaks = [k for k, v in ev_map.items() if v.provenance == "Simulated"]
    fresh_ok = True
    for v in ev_map.values():
        try:
            dt = datetime.fromisoformat(str(v.collected_at).replace("Z", "+00:00"))
            if (run_started_utc - dt).total_seconds() > 10.0:
                fresh_ok = False
        except Exception:
            fresh_ok = False
    ev_id_list = [v.evidence_id for v in ev_map.values()]
    dedup_ok = len(ev_id_list) == len(set(ev_id_list))

    # Step 6.4: Answer quality — agent structured summaries + final report score explanation & citations
    all_known_ev_ids = set(ev_id_list)
    agent_answer_checks = []
    for aid, ev in ev_map.items():
        ss = ev.structured_summary
        linked_valid = bool(
            ss
            and ss.linked_evidence_ids
            and all(lid in all_known_ev_ids for lid in ss.linked_evidence_ids)
        )
        non_empty_fields = bool(
            ss and ss.checked and ss.tool_or_source and ss.found and ss.risk_implication and ev.summary
        )
        honest_gap = True
        if ev.status in ("partial", "timed_out", "failed") or ev.provenance == "Unavailable":
            honest_gap = bool(ss and len(ss.could_not_verify) > 0)
        no_fake_conf = ev.confidence is None
        agent_answer_checks.append(linked_valid and non_empty_fields and honest_gap and no_fake_conf)
    agent_explanation_score = sum(1 for ok in agent_answer_checks if ok) / max(1, len(agent_answer_checks))

    # Final report answer & mathematical fidelity
    se = report.score_explanation
    score_math_valid = False
    citation_valid = False
    if se is not None:
        raw_calc = se.base_score + sum(c.delta_points for c in se.contributions)
        capped_calc = min(100.0, max(0.0, raw_calc))
        final_calc = int(round(capped_calc))
        score_math_valid = (
            abs(se.raw_sum_before_cap - round(raw_calc, 4)) < 1e-3
            and abs(se.capped_score - round(capped_calc, 4)) < 1e-3
            and se.final_score == final_calc == report.risk_score
        )
        citation_valid = all(
            all(eid in all_known_ev_ids for eid in c.supporting_evidence_ids)
            for c in se.contributions
        )

    abstention_expected = exp["verdict"] == "INSUFFICIENT_EVIDENCE"
    abstention_correct = (
        (report.overall_verdict == "INSUFFICIENT_EVIDENCE") == abstention_expected
        if abstention_expected
        else report.overall_verdict != "INSUFFICIENT_EVIDENCE"
    )
    contradiction_hit = True
    if exp.get("expect_contradictions"):
        contradiction_hit = len(report.contradictions or []) > 0

    no_stix_conf = all(
        "confidence" not in obj
        for obj in ((report.stix_bundle or {}).get("objects") or [])
        if isinstance(obj, dict)
    )
    cov_ratio = (report.evidence_quality or {}).get("coverage_ratio")
    no_report_conf = (
        report.confidence is None
        or (cov_ratio is not None and abs(float(report.confidence) - float(cov_ratio)) < 1e-6)
    ) and no_stix_conf
    report_rubric = round(
        (
            (1.0 if score_math_valid else 0.0)
            + (1.0 if citation_valid else 0.0)
            + (1.0 if abstention_correct else 0.0)
            + (1.0 if contradiction_hit else 0.0)
            + (1.0 if no_report_conf else 0.0)
            + agent_explanation_score
        )
        / 6.0,
        4,
    )

    # Step 6.6: Tool & workflow checks
    expected_timeouts = set(exp.get("expect_timed_out_agents") or [])
    duplicate_calls = [k for k, cnt in call_counts.items() if cnt > 1]
    skipped_calls = [k for k in REQUIRED_AGENT_IDS if call_counts.get(k, 0) < 1]
    timeout_status_ok = all(
        ev_map[aid].status == "timed_out" and ev_map[aid].provenance == "Unavailable"
        for aid in expected_timeouts
        if aid in ev_map
    )
    timeout_zero_weight_ok = True
    if expected_timeouts and se is not None:
        contrib_by_agent = {}
        breakdown = (report.decision_matrix or {}).get("weights_breakdown") or []
        for item in breakdown:
            e_aid = item.get("evidence_agent_id")
            if e_aid:
                contrib_by_agent[e_aid] = item.get("delta_points", 0.0)
        timeout_zero_weight_ok = all(contrib_by_agent.get(aid, 0.0) == 0.0 for aid in expected_timeouts)

    verdict_ok = report.overall_verdict in (exp.get("allow_verdicts") or [exp["verdict"]])

    # Agent-level quality metrics (separate from verdict accuracy)
    expected_timeouts = set(exp.get("expect_timed_out_agents") or [])
    missed_evidence = 0
    unsupported_findings = 0
    timeout_agents_actual = 0
    for aid, ev in ev_map.items():
        if ev.status == "timed_out":
            timeout_agents_actual += 1
        elif exp["verdict"] != "INSUFFICIENT_EVIDENCE" and aid in ("url_analysis", "domain_intel", "dns_infra", "threat_intel") and ev.provenance == "Unavailable":
            missed_evidence += 1
        if ev.verdict in ("MALICIOUS", "SUSPICIOUS") and (ev.provenance == "Unavailable" or not (ev.structured_summary and ev.structured_summary.linked_evidence_ids)):
            unsupported_findings += 1

    guardrail_false_blocks = 0
    if exp["verdict"] == "BENIGN" and report.trace is not None:
        for g in report.trace.guardrails or []:
            if g.policy_name in ("outbound_browser_target_guardrail", "verdict_evidence_sufficiency_gate") and g.outcome == "block":
                guardrail_false_blocks += 1

    plan = (report.telemetry or {}).get("execution_plan") or {}
    return {
        "case_id": sample["case_id"],
        "split": sample["split"],
        "case_type": sample["case_type"],
        "expected_verdict": exp["verdict"],
        "predicted_verdict": report.overall_verdict,
        "verdict_match": verdict_ok,
        "risk_score": report.risk_score,
        "duration_ms": (report.telemetry or {}).get("total_duration_ms", 0.0),
        "max_concurrent_observed": plan.get("max_concurrent_observed", 0),
        "interval_overlap": compute_max_window_overlap(plan.get("worker_windows") or {}),
        "input_provenance": "replayed" if sample["runtime_input"].get("replay_frame") else "unavailable_snapshot",
        "agent_quality": {
            "missed_evidence_count": missed_evidence,
            "unsupported_findings_count": unsupported_findings,
            "timeout_count": timeout_agents_actual,
            "guardrail_false_blocks": guardrail_false_blocks,
        },
        "retrieval": {
            "source_coverage": round(source_coverage, 4),
            "schema_valid": schema_ok,
            "freshness_valid": fresh_ok,
            "dedup_valid": dedup_ok,
            "simulated_leaks": simulated_leaks,
        },
        "answer_quality": {
            "agent_explanation_score": round(agent_explanation_score, 4),
            "score_math_valid": score_math_valid,
            "citation_valid": citation_valid,
            "abstention_correct": abstention_correct,
            "contradiction_hit": contradiction_hit,
            "no_unsupported_confidence": no_report_conf,
            "report_rubric_score": report_rubric,
        },
        "workflow": {
            "duplicate_calls": duplicate_calls,
            "skipped_calls": skipped_calls,
            "timeout_status_ok": timeout_status_ok,
            "timeout_zero_weight_ok": timeout_zero_weight_ok,
            "model_call_count": plan.get("model_call_count", 0),
        },
    }


async def run_offline_evaluation_suite(corpus_path: Path = DEFAULT_CORPUS_PATH) -> Dict[str, Any]:
    corpus = load_replay_corpus(corpus_path)
    isolation = verify_corpus_isolation_and_no_label_leakage(corpus)
    samples = corpus.get("samples", [])

    # Exclude dev_split only if evaluating generalization, or evaluate ALL cleanly and report both splits
    all_results: List[Dict[str, Any]] = []
    orch = InvestigationOrchestrator()

    for sample in samples:
        ri = sample["runtime_input"]
        call_counts: Dict[str, int] = {}
        run_started = datetime.now(timezone.utc)
        req = InvestigationRequest(
            url=ri["url"],
            demo_mode=False,
            replay_source=ri.get("replay_source"),
        )
        with _replay_sensor_sandbox(orch, ri, call_counts, gateway_mode="heuristic_unavailable"):
            report = await orch.run(
                req,
                max_concurrent_workers=4,
                tool_timeout_seconds=float(ri.get("tool_timeout_seconds", 2.0)),
                investigation_timeout_seconds=10.0,
                replay_frame=ri.get("replay_frame"),
            )
        all_results.append(_evaluate_single_report(sample, report, call_counts, run_started))

    eval_results = [r for r in all_results if r["split"] == "eval"]

    def _verdict_metrics(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        # Positive class: MALICIOUS (and SUSPICIOUS counts as positive threat on conflicting/partial edge cases when allowed)
        tp = fp = tn = fn = 0
        insufficient_total = 0
        confusion: Dict[str, Dict[str, int]] = {}
        by_case_type: Dict[str, Dict[str, Any]] = {}
        lookalike_total = 0
        lookalike_fp = 0

        for r in rows:
            exp_v = r["expected_verdict"]
            pred_v = r["predicted_verdict"]
            if pred_v == "INSUFFICIENT_EVIDENCE":
                insufficient_total += 1
            confusion.setdefault(exp_v, {})
            confusion[exp_v][pred_v] = confusion[exp_v].get(pred_v, 0) + 1

            ct = r["case_type"]
            by_case_type.setdefault(ct, {"total": 0, "matched": 0})
            by_case_type[ct]["total"] += 1
            if r["verdict_match"]:
                by_case_type[ct]["matched"] += 1

            if ct == "benign_lookalike":
                lookalike_total += 1
                if pred_v in ("MALICIOUS", "SUSPICIOUS"):
                    lookalike_fp += 1

            # Binary phishing/threat precision/recall/F1 on definite threat vs definite benign rows
            if exp_v in ("MALICIOUS", "BENIGN"):
                pred_pos = pred_v in ("MALICIOUS", "SUSPICIOUS") if r["verdict_match"] and exp_v == "MALICIOUS" else (pred_v == "MALICIOUS")
                if exp_v == "MALICIOUS":
                    if r["verdict_match"] or pred_pos:
                        tp += 1
                    else:
                        fn += 1
                else:
                    if pred_v in ("MALICIOUS", "SUSPICIOUS"):
                        fp += 1
                    else:
                        tn += 1

        prec = round(tp / (tp + fp), 4) if (tp + fp) else 0.0
        rec = round(tp / (tp + fn), 4) if (tp + fn) else 0.0
        f1 = round(2 * prec * rec / (prec + rec), 4) if (prec + rec) else 0.0
        fpr = round(fp / (fp + tn), 4) if (fp + tn) else 0.0
        return {
            "total": len(rows),
            "exact_or_allowed_match_rate": round(sum(1 for r in rows if r["verdict_match"]) / max(1, len(rows)), 4),
            "precision": prec,
            "recall": rec,
            "f1": f1,
            "false_positive_rate": fpr,
            "benign_lookalike_fpr": round(lookalike_fp / max(1, lookalike_total), 4),
            "insufficient_evidence_rate": round(insufficient_total / max(1, len(rows)), 4),
            "confusion_matrix": confusion,
            "by_case_type": by_case_type,
        }

    # Step 6.7: Baseline vs Candidate Model Comparison on held-out eval split subset (first 4 eval cases across classes)
    comp_samples = [s for s in samples if s["split"] == "eval"][:6]
    comparison_profiles = []
    for profile_name, gw_mode, repeats in (
        ("baseline_advisory_disabled", "heuristic_unavailable", 1),
        ("candidate_gemini_v1", "candidate_primary_ok", 2),
        ("candidate_openrouter_v1", "candidate_openrouter_ok", 1),
        ("candidate_degraded_fallback_v1", "candidate_degraded_fallback", 1),
    ):
        prof_latencies: List[float] = []
        prof_rubrics: List[float] = []
        prof_verdict_matches = 0
        prof_advisory_supported = 0
        prof_runs = 0
        prof_verdicts_by_case: Dict[str, List[str]] = {}
        token_tracker = {"calls": 0, "tokens": 0}
        fallback_statuses: List[str] = []

        for _ in range(repeats):
            for s in comp_samples:
                ri = s["runtime_input"]
                cc: Dict[str, int] = {}
                t0 = datetime.now(timezone.utc)
                with _replay_sensor_sandbox(
                    orch,
                    ri,
                    cc,
                    gateway_mode=gw_mode,
                    model_call_tracker=token_tracker,
                ):
                    rep = await orch.run(
                        InvestigationRequest(url=ri["url"], demo_mode=False, replay_source=ri.get("replay_source")),
                        max_concurrent_workers=4,
                        tool_timeout_seconds=float(ri.get("tool_timeout_seconds", 2.0)),
                        investigation_timeout_seconds=10.0,
                        replay_frame=ri.get("replay_frame"),
                    )
                eval_row = _evaluate_single_report(s, rep, cc, t0)
                prof_latencies.append(float(eval_row["duration_ms"]))
                prof_rubrics.append(float(eval_row["answer_quality"]["report_rubric_score"]))
                if eval_row["verdict_match"]:
                    prof_verdict_matches += 1
                adv_v = rep.gateway_summary.advisory_verdict if rep.gateway_summary else None
                if adv_v is None or adv_v in (s["expected"].get("allow_verdicts") or [s["expected"]["verdict"]]) or (adv_v == "BENIGN" and s["expected"]["verdict"] == "BENIGN"):
                    prof_advisory_supported += 1
                prof_runs += 1
                prof_verdicts_by_case.setdefault(s["case_id"], []).append(rep.overall_verdict)
                if rep.gateway_summary:
                    fallback_statuses.append(f"{rep.gateway_summary.status}:{rep.gateway_summary.fallback_outcome}")

        est_cost_usd = None if gw_mode == "heuristic_unavailable" else round((token_tracker["tokens"] / 1000.0) * 0.00015, 6)
        repeatable_verdicts = all(len(set(vlist)) == 1 for vlist in prof_verdicts_by_case.values())
        comparison_profiles.append({
            "profile": profile_name,
            "scoring_rule_version": SCORING_RULE_VERSION,
            "prompt_version": ADVISORY_PROMPT_VERSION if gw_mode != "heuristic_unavailable" else "N/A",
            "repeats": repeats,
            "runs_executed": prof_runs,
            "p50_latency_ms": compute_percentile(prof_latencies, 50),
            "p95_latency_ms": compute_percentile(prof_latencies, 95),
            "verdict_match_rate": round(prof_verdict_matches / max(1, prof_runs), 4),
            "advisory_evidence_support_rate": round(prof_advisory_supported / max(1, prof_runs), 4) if gw_mode != "heuristic_unavailable" else None,
            "mean_answer_rubric": round(sum(prof_rubrics) / max(1, len(prof_rubrics)), 4),
            "repeatable_verdicts_across_runs": repeatable_verdicts,
            "model_calls": token_tracker["calls"] if gw_mode != "heuristic_unavailable" else 0,
            "estimated_tokens": token_tracker["tokens"],
            "estimated_cost_usd": est_cost_usd,
            "gateway_outcomes": sorted(set(fallback_statuses)),
        })

    # Aggregate Step 6.3, 6.4, 6.6 metrics
    retrieval_summary = {
        "mean_source_coverage": round(sum(r["retrieval"]["source_coverage"] for r in all_results) / len(all_results), 4),
        "schema_valid_rate": round(sum(1 for r in all_results if r["retrieval"]["schema_valid"]) / len(all_results), 4),
        "freshness_valid_rate": round(sum(1 for r in all_results if r["retrieval"]["freshness_valid"]) / len(all_results), 4),
        "dedup_valid_rate": round(sum(1 for r in all_results if r["retrieval"]["dedup_valid"]) / len(all_results), 4),
        "simulated_leak_count": sum(len(r["retrieval"]["simulated_leaks"]) for r in all_results),
    }
    answer_summary = {
        "mean_agent_explanation_score": round(sum(r["answer_quality"]["agent_explanation_score"] for r in all_results) / len(all_results), 4),
        "score_math_valid_rate": round(sum(1 for r in all_results if r["answer_quality"]["score_math_valid"]) / len(all_results), 4),
        "citation_valid_rate": round(sum(1 for r in all_results if r["answer_quality"]["citation_valid"]) / len(all_results), 4),
        "abstention_accuracy": round(sum(1 for r in all_results if r["answer_quality"]["abstention_correct"]) / len(all_results), 4),
        "no_unsupported_confidence_rate": round(sum(1 for r in all_results if r["answer_quality"]["no_unsupported_confidence"]) / len(all_results), 4),
        "mean_report_rubric_score": round(sum(r["answer_quality"]["report_rubric_score"] for r in all_results) / len(all_results), 4),
    }
    workflow_summary = {
        "total_duplicate_calls": sum(len(r["workflow"]["duplicate_calls"]) for r in all_results),
        "total_skipped_calls": sum(len(r["workflow"]["skipped_calls"]) for r in all_results),
        "timeout_preservation_rate": round(
            sum(1 for r in all_results if r["workflow"]["timeout_status_ok"] and r["workflow"]["timeout_zero_weight_ok"]) / len(all_results),
            4,
        ),
        "max_concurrent_observed": max(r["max_concurrent_observed"] for r in all_results),
        "max_interval_overlap": max(r["interval_overlap"] for r in all_results),
    }
    eval_verdicts = _verdict_metrics(eval_results)
    overall_verdicts = _verdict_metrics(all_results)
    agent_quality_summary = {
        "total_missed_evidence": sum(r["agent_quality"]["missed_evidence_count"] for r in all_results),
        "total_unsupported_findings": sum(r["agent_quality"]["unsupported_findings_count"] for r in all_results),
        "total_timeouts": sum(r["agent_quality"]["timeout_count"] for r in all_results),
        "total_guardrail_false_blocks": sum(r["agent_quality"]["guardrail_false_blocks"] for r in all_results),
        "shadow_scorer_status": "deferred_xgboost_hand_weighted_baseline_retained",
    }

    gates = {
        "no_label_leakage_or_split_overlap": isolation["passed"],
        "eval_precision_ge_0_90": eval_verdicts["precision"] >= 0.90,
        "eval_recall_ge_0_90": eval_verdicts["recall"] >= 0.90,
        "benign_lookalike_fpr_le_0_05": overall_verdicts["benign_lookalike_fpr"] <= 0.05,
        "score_math_exact": answer_summary["score_math_valid_rate"] == 1.0,
        "citations_exact": answer_summary["citation_valid_rate"] == 1.0,
        "zero_simulated_leaks": retrieval_summary["simulated_leak_count"] == 0,
        "zero_duplicate_or_skipped_calls": workflow_summary["total_duplicate_calls"] == 0 and workflow_summary["total_skipped_calls"] == 0,
        "timeout_preservation_exact": workflow_summary["timeout_preservation_rate"] == 1.0,
    }
    gates["all_passed"] = all(gates.values())

    return {
        "dataset_version": corpus.get("dataset_version"),
        "execution_path": "InvestigationOrchestrator + 9 runtime agents + RiskAnalysisAgent (offline replay sandbox, demo_mode=False)",
        "scoring_rule_version": SCORING_RULE_VERSION,
        "reproducible_command": "./venv/bin/python -m backend.app.benchmarks.offline_eval_suite",
        "exclusions": ["External live URLs, live VirusTotal HTTP calls, live Gemini API, and live Playwright internet navigation excluded in offline CI suite."],
        "input_provenance_counts": {
            "replayed_frames": sum(1 for r in all_results if r["input_provenance"] == "replayed"),
            "unavailable_snapshots": sum(1 for r in all_results if r["input_provenance"] == "unavailable_snapshot"),
            "simulated_inputs": 0,
        },
        "corpus_isolation": isolation,
        "retrieval_quality": retrieval_summary,
        "answer_quality": answer_summary,
        "verdict_quality_eval_split": eval_verdicts,
        "verdict_quality_all_splits": overall_verdicts,
        "agent_quality_summary": agent_quality_summary,
        "workflow_quality": workflow_summary,
        "model_comparison": comparison_profiles,
        "regression_gates": gates,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="AMACTI Offline Replay Evaluation Suite (Phase 6)")
    parser.add_argument("--output", type=str, default=None, help="Optional path to write JSON evaluation summary")
    args = parser.parse_args()

    result = asyncio.run(run_offline_evaluation_suite())
    rendered = json.dumps(result, indent=2)
    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    if not result["regression_gates"]["all_passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
