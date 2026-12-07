"""
Observability exporter for AMACTI:
1. Bounded-label Prometheus metrics (zero investigation_id, user_id, or URL labels).
2. Optional Langfuse correlated span & score exporter (fail-safe; never breaks investigations).
3. Conditional engineering trace & dashboard link builder.
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

import httpx

from backend.app.config import settings
from backend.app.models.schemas import InvestigationTrace

logger = logging.getLogger("amacti.services.telemetry_export")

_DURATION_BUCKETS_MS = (50.0, 100.0, 250.0, 500.0, 1000.0, 2500.0, 5000.0, 10000.0, 25000.0, 60000.0)


def _escape_prom_label(val: Any) -> str:
    s = str(val if val is not None else "unknown")
    return s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")[:64]


def _format_labels(pairs: Tuple[Tuple[str, str], ...]) -> str:
    if not pairs:
        return ""
    inner = ",".join(f'{k}="{_escape_prom_label(v)}"' for k, v in pairs)
    return "{" + inner + "}"


class BoundedMetricsRegistry:
    """Thread-safe Prometheus text-format registry using strictly bounded labels."""

    def __init__(self):
        self._lock = threading.Lock()
        self._counters: Dict[str, Dict[Tuple[Tuple[str, str], ...], float]] = {}
        self._histograms: Dict[str, Dict[Tuple[Tuple[str, str], ...], Dict[str, Any]]] = {}
        self._meta: Dict[str, Tuple[str, str]] = {
            "amacti_investigations_total": ("counter", "Total completed AMACTI investigations by verdict, mode, and sufficiency."),
            "amacti_investigation_duration_ms": ("histogram", "Investigation end-to-end duration in milliseconds."),
            "amacti_agent_duration_ms": ("histogram", "Per-agent execution duration in milliseconds."),
            "amacti_tool_calls_total": ("counter", "Total tool calls by tool_name, status, and error_category."),
            "amacti_guardrail_outcomes_total": ("counter", "Guardrail policy evaluations by policy_name, outcome, and reason_code."),
            "amacti_model_advisory_requests_total": ("counter", "Model advisory requests by provider, status, and fallback_outcome."),
            "amacti_telemetry_export_errors_total": ("counter", "Total telemetry export failures by exporter."),
        }

    def inc(self, metric: str, labels: Dict[str, str], amount: float = 1.0) -> None:
        key = tuple(sorted((str(k), _escape_prom_label(v)) for k, v in labels.items()))
        with self._lock:
            bucket = self._counters.setdefault(metric, {})
            bucket[key] = bucket.get(key, 0.0) + float(amount)

    def observe(self, metric: str, labels: Dict[str, str], value_ms: float) -> None:
        val = max(0.0, float(value_ms))
        key = tuple(sorted((str(k), _escape_prom_label(v)) for k, v in labels.items()))
        with self._lock:
            h_map = self._histograms.setdefault(metric, {})
            entry = h_map.get(key)
            if entry is None:
                entry = {"buckets": {b: 0 for b in _DURATION_BUCKETS_MS}, "sum": 0.0, "count": 0}
                h_map[key] = entry
            for b in _DURATION_BUCKETS_MS:
                if val <= b:
                    entry["buckets"][b] += 1
            entry["sum"] += val
            entry["count"] += 1

    def render_prometheus_text(self) -> str:
        lines: List[str] = []
        with self._lock:
            for metric, (mtype, help_text) in self._meta.items():
                lines.append(f"# HELP {metric} {help_text}")
                lines.append(f"# TYPE {metric} {mtype}")
                if mtype == "counter":
                    for lpairs, val in sorted((self._counters.get(metric) or {}).items()):
                        lines.append(f"{metric}{_format_labels(lpairs)} {int(val) if val.is_integer() else val}")
                elif mtype == "histogram":
                    for lpairs, entry in sorted((self._histograms.get(metric) or {}).items()):
                        for b in _DURATION_BUCKETS_MS:
                            b_pairs = lpairs + (("le", str(b)),)
                            lines.append(f"{metric}_bucket{_format_labels(b_pairs)} {entry['buckets'][b]}")
                        inf_pairs = lpairs + (("le", "+Inf"),)
                        lines.append(f"{metric}_bucket{_format_labels(inf_pairs)} {entry['count']}")
                        lines.append(f"{metric}_sum{_format_labels(lpairs)} {round(entry['sum'], 3)}")
                        lines.append(f"{metric}_count{_format_labels(lpairs)} {entry['count']}")
        return "\n".join(lines) + "\n"


metrics_registry = BoundedMetricsRegistry()


def record_trace_prometheus_metrics(trace: InvestigationTrace) -> None:
    """Record bounded-label metrics from an InvestigationTrace (zero PII/IDs/URLs)."""
    if not settings.ENABLE_PROMETHEUS_METRICS or trace is None:
        return
    suff = str((trace.evidence_sufficiency or {}).get("sufficiency") or "UNKNOWN")
    mode = str(trace.activity_mode or "live")
    verdict = str(trace.overall_verdict or "INSUFFICIENT_EVIDENCE")

    metrics_registry.inc(
        "amacti_investigations_total",
        {"verdict": verdict, "activity_mode": mode, "sufficiency": suff},
    )
    metrics_registry.observe(
        "amacti_investigation_duration_ms",
        {"activity_mode": mode, "verdict": verdict},
        float(trace.elapsed_ms or 0.0),
    )

    for ag in trace.agent_executions or []:
        metrics_registry.observe(
            "amacti_agent_duration_ms",
            {"agent_id": ag.agent_id, "stage": ag.stage, "status": ag.status},
            float(ag.duration_ms or 0.0),
        )

    for tc in trace.tool_calls or []:
        metrics_registry.inc(
            "amacti_tool_calls_total",
            {
                "tool_name": tc.tool_name,
                "status": tc.status,
                "error_category": tc.error_category or "none",
            },
        )

    for g in trace.guardrails or []:
        metrics_registry.inc(
            "amacti_guardrail_outcomes_total",
            {
                "policy_name": g.policy_name,
                "outcome": g.outcome,
                "reason_code": g.reason_code,
            },
        )

    if trace.model_advisory is not None:
        adv = trace.model_advisory
        metrics_registry.inc(
            "amacti_model_advisory_requests_total",
            {
                "provider": adv.actual_provider or "none",
                "status": adv.status or "unavailable",
                "fallback_outcome": adv.fallback_outcome or "unknown",
            },
        )


def build_observability_links(correlation_id: Optional[str]) -> Dict[str, Optional[str]]:
    """Return Langfuse/Grafana deep links ONLY when configured in settings."""
    langfuse_url: Optional[str] = None
    grafana_url: Optional[str] = None

    if settings.ENABLE_LANGFUSE_EXPORT and settings.LANGFUSE_HOST and correlation_id:
        host = settings.LANGFUSE_HOST.rstrip("/")
        langfuse_url = f"{host}/trace/{quote(str(correlation_id), safe='')}"

    if settings.GRAFANA_DASHBOARD_URL:
        base = settings.GRAFANA_DASHBOARD_URL.strip()
        if correlation_id and "var-correlation_id" not in base:
            sep = "&" if "?" in base else "?"
            grafana_url = f"{base}{sep}var-correlation_id={quote(str(correlation_id), safe='')}"
        else:
            grafana_url = base

    return {
        "langfuse_trace_url": langfuse_url,
        "grafana_dashboard_url": grafana_url,
    }


def build_langfuse_batch_events(
    trace: InvestigationTrace,
    eval_scores: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """Convert an InvestigationTrace into Langfuse Ingestion API batch items."""
    now_iso = datetime.now(timezone.utc).isoformat()
    trace_id = trace.correlation_id
    batch: List[Dict[str, Any]] = [
        {
            "id": f"evt:{trace_id}:root",
            "type": "trace-create",
            "timestamp": trace.started_at or now_iso,
            "body": {
                "id": trace_id,
                "name": "amacti.investigation",
                "sessionId": trace.replay_case_id or trace.domain,
                "userId": trace.owner_id,
                "tags": [trace.activity_mode, trace.overall_verdict],
                "input": {"sanitized_target_url": trace.sanitized_target_url, "domain": trace.domain, "replay_case_id": trace.replay_case_id},
                "output": {"overall_verdict": trace.overall_verdict, "risk_score": trace.risk_score, "risk_tier": trace.risk_tier},
                "metadata": {"investigation_id": trace.investigation_id, "correlation_id": trace.correlation_id, "evidence_sufficiency": trace.evidence_sufficiency},
            },
        }
    ]

    for ag in trace.agent_executions or []:
        batch.append({
            "id": f"evt:{ag.span_id}",
            "type": "span-create",
            "timestamp": ag.started_at or now_iso,
            "body": {
                "id": ag.span_id,
                "traceId": trace_id,
                "parentObservationId": None if ag.parent_id.endswith(":root") else ag.parent_id,
                "name": f"agent.{ag.agent_id}",
                "startTime": ag.started_at or now_iso,
                "endTime": ag.ended_at or now_iso,
                "level": "ERROR" if ag.status in ("failed", "timed_out") else "DEFAULT",
                "statusMessage": ag.status,
                "metadata": {
                    "stage": ag.stage,
                    "queue_time_ms": ag.queue_time_ms,
                    "duration_ms": ag.duration_ms,
                    "provenance": ag.provenance,
                    "input_evidence_ids": ag.input_evidence_ids,
                    "output_evidence_id": ag.output_evidence_id,
                },
            },
        })

    for tc in trace.tool_calls or []:
        batch.append({
            "id": f"evt:{tc.tool_call_id}",
            "type": "span-create",
            "timestamp": tc.started_at or now_iso,
            "body": {
                "id": tc.tool_call_id,
                "traceId": trace_id,
                "parentObservationId": tc.parent_id,
                "name": f"tool.{tc.tool_name}",
                "startTime": tc.started_at or now_iso,
                "endTime": tc.ended_at or now_iso,
                "level": "ERROR" if tc.status in ("failed", "timed_out") else "DEFAULT",
                "statusMessage": tc.error_category or tc.status,
                "input": tc.sanitized_input,
                "metadata": {
                    "attempts": tc.attempts,
                    "policy_decision": tc.policy_decision,
                    "duration_ms": tc.duration_ms,
                    "evidence_produced": tc.evidence_produced,
                },
            },
        })

    for g in trace.guardrails or []:
        batch.append({
            "id": f"evt:{g.guardrail_id}",
            "type": "event-create",
            "timestamp": g.timestamp or now_iso,
            "body": {
                "id": g.guardrail_id,
                "traceId": trace_id,
                "parentObservationId": g.parent_id,
                "name": f"guardrail.{g.policy_name}",
                "startTime": g.timestamp or now_iso,
                "level": "WARNING" if g.outcome in ("block", "review") else "DEFAULT",
                "metadata": {
                    "policy_version": g.policy_version,
                    "requested_action": g.requested_action,
                    "outcome": g.outcome,
                    "reason_code": g.reason_code,
                    "dispatched": g.dispatched,
                },
            },
        })

    if trace.model_advisory is not None:
        adv = trace.model_advisory
        usage_payload = None
        if adv.total_tokens is not None or adv.prompt_tokens is not None or adv.completion_tokens is not None:
            usage_payload = {
                "input": adv.prompt_tokens,
                "output": adv.completion_tokens,
                "total": adv.total_tokens,
                "totalCost": adv.cost_usd if adv.cost_known else None,
            }
        batch.append({
            "id": f"evt:{adv.span_id}",
            "type": "generation-create",
            "timestamp": now_iso,
            "body": {
                "id": adv.span_id,
                "traceId": trace_id,
                "name": "model.advisory",
                "model": adv.model_id,
                "usage": usage_payload,
                "level": "WARNING" if adv.status in ("degraded", "unavailable") else "DEFAULT",
                "statusMessage": adv.failure_reason or adv.status,
                "metadata": {
                    "selected_provider": adv.selected_provider,
                    "actual_provider": adv.actual_provider,
                    "fallback_outcome": adv.fallback_outcome,
                    "latency_ms": adv.latency_ms,
                    "ttft_ms": adv.ttft_ms,
                    "ttft_measured": adv.ttft_measured,
                    "cost_known": adv.cost_known,
                    "affects_verdict": adv.affects_verdict,
                },
            },
        })

    if trace.scoring is not None:
        sc = trace.scoring
        batch.append({
            "id": f"evt:{sc.span_id}",
            "type": "span-create",
            "timestamp": now_iso,
            "body": {
                "id": sc.span_id,
                "traceId": trace_id,
                "parentObservationId": sc.parent_id,
                "name": f"scorer.{sc.scorer_version}",
                "output": {"verdict": sc.final_verdict, "score": sc.final_score, "risk_tier": sc.risk_tier},
                "metadata": {"evidence_used": sc.evidence_used, "duration_ms": sc.duration_ms},
            },
        })
        batch.append({
            "id": f"evt:{trace_id}:score:risk",
            "type": "score-create",
            "timestamp": now_iso,
            "body": {
                "id": f"score:{trace_id}:risk",
                "traceId": trace_id,
                "name": "amacti_risk_score",
                "value": sc.final_score,
                "comment": sc.final_verdict,
            },
        })
        cov = (sc.evidence_sufficiency or {}).get("coverage_ratio")
        if cov is not None:
            batch.append({
                "id": f"evt:{trace_id}:score:cov",
                "type": "score-create",
                "timestamp": now_iso,
                "body": {
                    "id": f"score:{trace_id}:cov",
                    "traceId": trace_id,
                    "name": "evidence_coverage_ratio",
                    "value": float(cov),
                },
            })

    for idx, es in enumerate(eval_scores or [], start=1):
        batch.append({
            "id": f"evt:{trace_id}:eval:{idx}",
            "type": "score-create",
            "timestamp": now_iso,
            "body": {
                "id": f"score:{trace_id}:eval:{idx}",
                "traceId": trace_id,
                "name": str(es.get("name", f"eval_score_{idx}")),
                "value": float(es.get("value", 0.0)),
                "comment": es.get("comment"),
            },
        })

    return batch


async def export_trace_to_langfuse(
    trace: InvestigationTrace,
    *,
    eval_scores: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Best-effort async Langfuse trace export; never throws into callers."""
    if not settings.ENABLE_LANGFUSE_EXPORT:
        return {"exported": False, "reason": "disabled"}
    if not (settings.LANGFUSE_HOST and settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY):
        return {"exported": False, "reason": "unconfigured"}

    url = f"{settings.LANGFUSE_HOST.rstrip('/')}/api/public/ingestion"
    batch = build_langfuse_batch_events(trace, eval_scores=eval_scores)
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.post(
                url,
                auth=(settings.LANGFUSE_PUBLIC_KEY, settings.LANGFUSE_SECRET_KEY),
                json={"batch": batch},
            )
            if 200 <= resp.status_code < 300:
                return {"exported": True, "events": len(batch), "status_code": resp.status_code}
            metrics_registry.inc("amacti_telemetry_export_errors_total", {"exporter": "langfuse"})
            logger.warning(f"Langfuse export HTTP {resp.status_code}")
            return {"exported": False, "reason": f"http_{resp.status_code}"}
    except Exception as exc:
        metrics_registry.inc("amacti_telemetry_export_errors_total", {"exporter": "langfuse"})
        logger.warning(f"Langfuse export failed (ignored cleanly): {type(exc).__name__}")
        return {"exported": False, "reason": type(exc).__name__}
