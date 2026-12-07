import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from backend.app.services.redaction import redact_secrets_in_text

STREAM_SCHEMA_VERSION = "3.0"

StreamEventType = Literal[
    "investigation_started",
    "agent_started",
    "tool_started",
    "tool_completed",
    "tool_failed",
    "guardrail_evaluated",
    "agent_handoff",
    "model_advisory_completed",
    "scorer_completed",
    "trace_persisted",
    "evidence_collected",
    "agent_completed",
    "score_updated",
    "report_completed",
    "persistence_failed",
    "investigation_cancelled",
    "investigation_timed_out",
]

AGENT_WORKSTATION_MAP: Dict[str, List[int]] = {
    "domain_intel": [1],
    "dns_infra": [2, 3, 7],
    "url_analysis": [4],
    "threat_intel": [5],
    "reputation": [6],
    "visual_analysis": [8],
    "episodic_memory": [8],
    "debate_verification": [8],
    "risk_analysis": [8],
}

AGENT_DEFAULT_TOOL_MAP: Dict[str, str] = {
    "url_analysis": "url_lexical_analyzer",
    "domain_intel": "domain_typosquat_whois",
    "reputation": "virustotal_reputation_feed",
    "dns_infra": "socket_dns_tls_probe",
    "threat_intel": "mitre_heuristic_mapper",
    "visual_analysis": "playwright_chromium_dom",
    "episodic_memory": "neo4j_episodic_graph",
    "debate_verification": "adversarial_debate_llm",
    "risk_analysis": "risk_matrix_correlation",
}

SENSITIVE_STREAM_KEYS = {
    "prompt",
    "prompts",
    "system_prompt",
    "user_prompt",
    "api_key",
    "apikey",
    "google_api_key",
    "openai_api_key",
    "virustotal_api_key",
    "token",
    "auth_token",
    "secret",
    "password",
    "authorization",
    "reasoning_thoughts",
    "private_reasoning",
    "chain_of_thought",
    "raw_response",
    "dom_text",
    "text_snippet",
    "inputs",
    "raw_html",
    "cookies",
    "headers",
    "screenshot_data_uri",
}


def sanitize_stream_value(value: Any, max_str_len: int = 400) -> Any:
    """Recursively strip prompts, credentials, private reasoning, and raw sensitive outputs."""
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        redacted = redact_secrets_in_text(value)
        return redacted if len(redacted) <= max_str_len else redacted[:max_str_len] + "..."
    if isinstance(value, list):
        return [sanitize_stream_value(item, max_str_len=max_str_len) for item in value[:25]]
    if isinstance(value, dict):
        cleaned: Dict[str, Any] = {}
        for k, v in value.items():
            key_lower = str(k).strip().lower()
            if key_lower in SENSITIVE_STREAM_KEYS or any(
                tok in key_lower for tok in ("secret", "password", "api_key", "token", "private_reasoning")
            ):
                continue
            if key_lower == "capture_preview_uri":
                if (
                    isinstance(v, str)
                    and len(v) <= 1_500_000
                    and re.match(r"^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$", v.strip(), re.I)
                ):
                    cleaned[str(k)] = v.strip()
                continue
            cleaned[str(k)] = sanitize_stream_value(v, max_str_len=max_str_len)
        return cleaned
    return redact_secrets_in_text(str(value))[:max_str_len]


def build_stream_event(
    *,
    event_type: StreamEventType,
    investigation_id: str,
    seq: int,
    agent_id: Optional[str] = None,
    agent_name: Optional[str] = None,
    tool: Optional[str] = None,
    status: Optional[str] = None,
    duration_ms: Optional[float] = None,
    evidence_id: Optional[str] = None,
    evidence_ids: Optional[List[str]] = None,
    provenance: Optional[str] = None,
    message: str = "",
    progress: Optional[int] = None,
    span_id: Optional[str] = None,
    parent_span_id: Optional[str] = None,
    stage: Optional[str] = None,
    correlation_id: Optional[str] = None,
    payload: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Construct a versioned, sanitized execution stream event."""
    workstation_ids = AGENT_WORKSTATION_MAP.get(agent_id or "", [])
    event: Dict[str, Any] = {
        "schema_version": STREAM_SCHEMA_VERSION,
        "event_type": event_type,
        "step": event_type.upper(),
        "investigation_id": investigation_id,
        "seq": int(seq),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "agent_id": agent_id,
        "agent_name": agent_name,
        "workstation_ids": workstation_ids,
        "tool": tool,
        "status": status,
        "duration_ms": round(float(duration_ms), 2) if duration_ms is not None else None,
        "evidence_id": evidence_id,
        "evidence_ids": list(evidence_ids) if evidence_ids else ([evidence_id] if evidence_id else []),
        "provenance": provenance,
        "message": sanitize_stream_value(message, max_str_len=500),
        "progress": progress,
    }
    if span_id:
        event["span_id"] = span_id
    if parent_span_id:
        event["parent_span_id"] = parent_span_id
    if stage:
        event["stage"] = stage
    if correlation_id:
        event["correlation_id"] = correlation_id
    if payload:
        event["payload"] = sanitize_stream_value(payload)
    return event
