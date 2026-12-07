"""
Observable trace collector, URL/payload redactor, and local offline replay loader.

Records span IDs, parent-child relationships, tool attempts/errors, guardrail decisions,
shared-state agent handoffs, scorer attribution, model advisory usage/cost/TTFT, and
persistence status while scrubbing secrets, raw prompts, page bodies, and sensitive params.
"""

from __future__ import annotations

import json
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from backend.app.services.redaction import redact_secrets_in_text
from backend.app.models.schemas import (
    AgentExecutionTrace,
    AgentHandoffTrace,
    ExecutionActivityMode,
    GuardrailDecisionTrace,
    GuardrailOutcome,
    InvestigationTrace,
    ModelAdvisoryTrace,
    PersistenceTrace,
    ScoringTrace,
    ToolCallTrace,
    ToolExecutionKind,
)

DEFAULT_REPLAY_CORPUS_PATH = Path(__file__).resolve().parents[1].parent / "data" / "offline_replay_eval_v1.json"

_SENSITIVE_QUERY_KEYS = (
    "token",
    "auth",
    "key",
    "api_key",
    "apikey",
    "secret",
    "password",
    "passwd",
    "pass",
    "pwd",
    "code",
    "otp",
    "pin",
    "session",
    "sid",
    "sig",
    "signature",
    "access_token",
    "id_token",
    "refresh_token",
    "credential",
)

_SENSITIVE_FIELD_TOKENS = (
    "prompt",
    "secret",
    "password",
    "api_key",
    "apikey",
    "token",
    "private_reasoning",
    "chain_of_thought",
    "reasoning_thoughts",
    "raw_html",
    "dom_text",
    "text_snippet",
    "body",
    "cookies",
    "authorization",
    "screenshot_data_uri",
)


def sanitize_trace_url(raw_url: Optional[str], max_len: int = 240) -> str:
    """Mask sensitive query parameters & userinfo from URLs before recording to traces."""
    if not raw_url:
        return ""
    text = str(raw_url).strip()
    try:
        parsed = urlparse(text if "://" in text else f"https://{text}")
        netloc = parsed.hostname or parsed.netloc
        if parsed.port:
            netloc = f"{netloc}:{parsed.port}"
        if parsed.query:
            pairs = parse_qsl(parsed.query, keep_blank_values=True)
            masked_pairs = []
            for k, v in pairs[:15]:
                kl = k.lower()
                if any(tok in kl for tok in _SENSITIVE_QUERY_KEYS):
                    masked_pairs.append((k, "[REDACTED]"))
                else:
                    masked_pairs.append((k, v[:40] + ("..." if len(v) > 40 else "")))
            safe_query = urlencode(masked_pairs)
        else:
            safe_query = ""
        rebuilt = urlunparse((parsed.scheme, netloc, parsed.path[:160], "", safe_query, ""))
        rebuilt = redact_secrets_in_text(rebuilt)
        return rebuilt if len(rebuilt) <= max_len else rebuilt[:max_len] + "..."
    except Exception:
        cleaned = re.sub(r"://[^/@]+@", "://[REDACTED]@", text)
        return redact_secrets_in_text(cleaned)[:max_len]


def sanitize_trace_dict(value: Any, max_str_len: int = 240) -> Any:
    """Scrub secrets, raw prompts, page bodies, and hidden reasoning from trace metadata."""
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        redacted = redact_secrets_in_text(value)
        return redacted if len(redacted) <= max_str_len else redacted[:max_str_len] + "..."
    if isinstance(value, list):
        return [sanitize_trace_dict(item, max_str_len=max_str_len) for item in value[:20]]
    if isinstance(value, dict):
        out: Dict[str, Any] = {}
        for k, v in value.items():
            kl = str(k).strip().lower()
            if any(tok in kl for tok in _SENSITIVE_FIELD_TOKENS):
                continue
            if kl in ("url", "target_url", "final_url", "redirect_url"):
                out[str(k)] = sanitize_trace_url(str(v) if v is not None else "")
            else:
                out[str(k)] = sanitize_trace_dict(v, max_str_len=max_str_len)
        return out
    return redact_secrets_in_text(str(value))[:max_str_len]


def derive_replay_case_id(replay_source: Optional[str]) -> Optional[str]:
    if not replay_source:
        return None
    raw = str(replay_source).strip()
    if "#" in raw:
        return raw.split("#", 1)[1].strip() or None
    return raw


def load_vetted_replay_case(case_id: str, corpus_path: Path = DEFAULT_REPLAY_CORPUS_PATH) -> Optional[Dict[str, Any]]:
    """Load an approved offline replay case from offline_replay_eval_v1.json without expected labels."""
    if not case_id or not corpus_path.exists():
        return None
    with open(corpus_path, "r", encoding="utf-8") as f:
        corpus = json.load(f)
    for sample in corpus.get("samples", []):
        if sample.get("case_id") == case_id:
            ri = dict(sample.get("runtime_input") or {})
            return {
                "case_id": sample["case_id"],
                "split": sample.get("split"),
                "case_type": sample.get("case_type"),
                "captured_at": sample.get("captured_at"),
                "runtime_input": ri,
            }
    return None


def list_vetted_replay_cases(corpus_path: Path = DEFAULT_REPLAY_CORPUS_PATH) -> List[Dict[str, Any]]:
    """List curated offline replay cases for UI / API replay execution (no ground-truth labels)."""
    if not corpus_path.exists():
        return []
    with open(corpus_path, "r", encoding="utf-8") as f:
        corpus = json.load(f)
    items: List[Dict[str, Any]] = []
    for sample in corpus.get("samples", []):
        ri = sample.get("runtime_input") or {}
        items.append({
            "case_id": sample["case_id"],
            "split": sample.get("split"),
            "case_type": sample.get("case_type"),
            "captured_at": sample.get("captured_at"),
            "url": ri.get("url"),
            "domain": ri.get("domain"),
            "replay_source": ri.get("replay_source"),
            "has_replay_frame": bool(ri.get("replay_frame")),
            "simulated_timeout_agents": list(ri.get("simulate_timeout_agents") or []),
            "tool_timeout_seconds": ri.get("tool_timeout_seconds"),
        })
    return items


class TraceCollector:
    """Thread/task-safe single-investigation execution trace accumulator."""

    def __init__(
        self,
        *,
        investigation_id: str,
        target_url: str,
        domain: str,
        started_perf: float,
        activity_mode: ExecutionActivityMode,
        replay_source: Optional[str] = None,
        replay_case_id: Optional[str] = None,
        fixture_source: Optional[str] = None,
        correlation_id: Optional[str] = None,
    ):
        self.investigation_id = investigation_id
        self.correlation_id = correlation_id or f"corr-{investigation_id}"
        self.root_span_id = f"span:{investigation_id}:root"
        self.started_perf = started_perf
        self.started_at = datetime.now(timezone.utc).isoformat()
        self.activity_mode: ExecutionActivityMode = activity_mode
        self.replay_source = replay_source
        self.replay_case_id = replay_case_id or derive_replay_case_id(replay_source)
        self.fixture_source = fixture_source
        self.sanitized_target_url = sanitize_trace_url(target_url)
        self.domain = domain

        self._agent_map: Dict[str, AgentExecutionTrace] = {}
        self._agent_order: List[str] = []
        self._tool_calls: List[ToolCallTrace] = []
        self._handoffs: List[AgentHandoffTrace] = []
        self._guardrails: List[GuardrailDecisionTrace] = []
        self._scoring: Optional[ScoringTrace] = None
        self._model_advisory: Optional[ModelAdvisoryTrace] = None
        self._persistence = PersistenceTrace()

    def offset_ms(self, perf_ts: Optional[float] = None) -> float:
        now = time.perf_counter() if perf_ts is None else perf_ts
        return round(max(0.0, (now - self.started_perf) * 1000.0), 2)

    def start_agent(
        self,
        *,
        agent_id: str,
        agent_name: str,
        stage: str,
        queue_time_ms: float = 0.0,
        input_evidence_ids: Optional[List[str]] = None,
        parent_id: Optional[str] = None,
        activity_mode: Optional[ExecutionActivityMode] = None,
    ) -> str:
        span_id = f"span:{self.investigation_id}:agent:{agent_id}"
        rec = AgentExecutionTrace(
            span_id=span_id,
            parent_id=parent_id or self.root_span_id,
            agent_id=agent_id,
            agent_name=agent_name,
            stage=stage,
            started_at=datetime.now(timezone.utc).isoformat(),
            started_offset_ms=self.offset_ms(),
            queue_time_ms=round(max(0.0, queue_time_ms), 2),
            status="running",
            provenance="Unavailable",
            activity_mode=activity_mode or self.activity_mode,
            input_evidence_ids=list(input_evidence_ids or []),
            output_evidence_id=None,
            tool_call_ids=[],
        )
        self._agent_map[agent_id] = rec
        if agent_id not in self._agent_order:
            self._agent_order.append(agent_id)
        return span_id

    def finish_agent(
        self,
        *,
        agent_id: str,
        status: str,
        provenance: str,
        duration_ms: float,
        output_evidence_id: Optional[str] = None,
        activity_mode: Optional[ExecutionActivityMode] = None,
    ) -> Optional[AgentExecutionTrace]:
        rec = self._agent_map.get(agent_id)
        if not rec:
            return None
        rec.ended_at = datetime.now(timezone.utc).isoformat()
        rec.ended_offset_ms = self.offset_ms()
        rec.duration_ms = round(max(0.0, float(duration_ms)), 2)
        rec.status = status
        rec.provenance = provenance  # type: ignore[assignment]
        rec.output_evidence_id = output_evidence_id
        if activity_mode:
            rec.activity_mode = activity_mode
        return rec

    def get_agent_span_id(self, agent_id: str) -> str:
        rec = self._agent_map.get(agent_id)
        if rec:
            return rec.span_id
        return f"span:{self.investigation_id}:agent:{agent_id}"

    @staticmethod
    def _infer_execution_kind(
        *,
        status: str,
        policy_decision: str,
        activity_mode: ExecutionActivityMode,
        sanitized_input: Dict[str, Any],
    ) -> ToolExecutionKind:
        if status == "timed_out":
            return "timeout"
        if policy_decision == "block":
            return "block"
        if status == "unavailable":
            return "skip"
        mode_val = str(sanitized_input.get("mode") or sanitized_input.get("capture_mode") or "").lower()
        if activity_mode == "replay" or "replay" in mode_val:
            return "replay"
        if "cache" in mode_val:
            return "cache"
        if "live" in mode_val:
            return "external"
        return "local"

    def record_tool_call(
        self,
        *,
        agent_id: str,
        agent_name: str,
        tool_name: str,
        sanitized_input: Optional[Dict[str, Any]] = None,
        policy_decision: str = "allow",
        execution_kind: Optional[ToolExecutionKind] = None,
        started_offset_ms: Optional[float] = None,
        ended_offset_ms: Optional[float] = None,
        duration_ms: float = 0.0,
        attempts: int = 1,
        status: str = "completed",
        error_category: Optional[str] = None,
        error_summary: Optional[str] = None,
        evidence_produced: Optional[str] = None,
        parent_id: Optional[str] = None,
        activity_mode: Optional[ExecutionActivityMode] = None,
    ) -> ToolCallTrace:
        idx = len(self._tool_calls) + 1
        tc_id = f"tool:{self.investigation_id}:{agent_id}:{idx}:{uuid.uuid4().hex[:6]}"
        end_off = self.offset_ms() if ended_offset_ms is None else round(float(ended_offset_ms), 2)
        start_off = (
            round(max(0.0, end_off - float(duration_ms)), 2)
            if started_offset_ms is None
            else round(float(started_offset_ms), 2)
        )
        clean_input = sanitize_trace_dict(sanitized_input or {})
        effective_mode = activity_mode or self.activity_mode
        resolved_kind = execution_kind or self._infer_execution_kind(
            status=status,
            policy_decision=policy_decision,
            activity_mode=effective_mode,
            sanitized_input=clean_input if isinstance(clean_input, dict) else {},
        )
        tc = ToolCallTrace(
            tool_call_id=tc_id,
            parent_id=parent_id or self.get_agent_span_id(agent_id),
            agent_id=agent_id,
            agent_name=agent_name,
            tool_name=tool_name,
            sanitized_input=clean_input if isinstance(clean_input, dict) else {},
            policy_decision=policy_decision,
            execution_kind=resolved_kind,
            started_at=datetime.now(timezone.utc).isoformat(),
            ended_at=datetime.now(timezone.utc).isoformat(),
            started_offset_ms=start_off,
            ended_offset_ms=end_off,
            duration_ms=round(max(0.0, float(duration_ms)), 2),
            attempts=max(1, int(attempts)),
            status=status,
            error_category=error_category,
            error_summary=sanitize_trace_dict(error_summary, max_str_len=240) if error_summary else None,
            evidence_produced=evidence_produced,
            activity_mode=effective_mode,
        )
        self._tool_calls.append(tc)
        agent_rec = self._agent_map.get(agent_id)
        if agent_rec and tc_id not in agent_rec.tool_call_ids:
            agent_rec.tool_call_ids.append(tc_id)
        return tc

    def record_guardrail(
        self,
        *,
        agent_id: str,
        policy_name: str,
        policy_version: str,
        requested_action: str,
        outcome: GuardrailOutcome,
        reason_code: str,
        dispatched: bool,
        sanitized_target: Optional[str] = None,
        parent_id: Optional[str] = None,
    ) -> GuardrailDecisionTrace:
        idx = len(self._guardrails) + 1
        rec = GuardrailDecisionTrace(
            guardrail_id=f"guard:{self.investigation_id}:{idx}",
            parent_id=parent_id or self.get_agent_span_id(agent_id),
            agent_id=agent_id,
            policy_name=policy_name,
            policy_version=policy_version,
            requested_action=requested_action,
            outcome=outcome,
            reason_code=reason_code,
            dispatched=bool(dispatched),
            sanitized_target=sanitize_trace_url(sanitized_target) if sanitized_target else None,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        self._guardrails.append(rec)
        return rec

    def record_handoff(
        self,
        *,
        producer_agent_id: str,
        consumer_agent_id: str,
        stage: str,
        evidence_ids: Optional[List[str]] = None,
        shared_state_keys: Optional[List[str]] = None,
        used_by_downstream: bool = True,
        usage_note: str = "",
    ) -> AgentHandoffTrace:
        idx = len(self._handoffs) + 1
        rec = AgentHandoffTrace(
            handoff_id=f"handoff:{self.investigation_id}:{idx}",
            producer_agent_id=producer_agent_id,
            consumer_agent_id=consumer_agent_id,
            stage=stage,
            evidence_ids=[e for e in (evidence_ids or []) if e],
            shared_state_keys=list(shared_state_keys or []),
            used_by_downstream=bool(used_by_downstream),
            usage_note=usage_note,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        self._handoffs.append(rec)
        return rec

    def set_model_advisory(self, advisory: ModelAdvisoryTrace) -> None:
        self._model_advisory = advisory

    def set_scoring(self, scoring: ScoringTrace) -> None:
        self._scoring = scoring

    def build_trace(
        self,
        *,
        overall_verdict: str,
        risk_score: int,
        risk_tier: str,
        evidence_sufficiency: Optional[Dict[str, Any]],
        elapsed_ms: float,
        owner_id: Optional[str] = None,
    ) -> InvestigationTrace:
        executions = [self._agent_map[aid] for aid in self._agent_order if aid in self._agent_map]
        return InvestigationTrace(
            trace_version="1.0",
            investigation_id=self.investigation_id,
            correlation_id=self.correlation_id,
            owner_id=owner_id,
            activity_mode=self.activity_mode,
            replay_source=self.replay_source,
            replay_case_id=self.replay_case_id,
            fixture_source=self.fixture_source,
            sanitized_target_url=self.sanitized_target_url,
            domain=self.domain,
            started_at=self.started_at,
            ended_at=datetime.now(timezone.utc).isoformat(),
            elapsed_ms=round(max(0.0, float(elapsed_ms)), 2),
            overall_verdict=overall_verdict,
            risk_score=int(risk_score),
            risk_tier=risk_tier,
            evidence_sufficiency=dict(evidence_sufficiency or {}),
            agent_executions=executions,
            tool_calls=list(self._tool_calls),
            handoffs=list(self._handoffs),
            guardrails=list(self._guardrails),
            scoring=self._scoring,
            model_advisory=self._model_advisory,
            persistence=self._persistence,
        )
