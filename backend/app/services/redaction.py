"""
Shared secret and credential redaction utilities for traces, WebSocket events,
gateway logs, and error paths.
"""

from __future__ import annotations

import re
from typing import Optional

from backend.app.config import settings

# Common API key / Bearer token patterns (including Google AIza..., OpenAI/OpenRouter sk-..., Bearer ...)
_SECRET_VALUE_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z\-_]{10,}"),
    re.compile(r"sk-(?:or-v1-|proj-|ant-)?[0-9A-Za-z\-_]{12,}"),
    re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9\-._~+/]+=*"),
    re.compile(r"(?i)((?:api_?key|google_api_key|key|token|secret|password|auth)\s*[=:]\s*)([^\s&,\"';}{)]+)"),
)


def _active_configured_secrets() -> tuple[str, ...]:
    """Return non-empty configured secrets so exact matches are always scrubbed."""
    candidates = [
        getattr(settings, "GEMINI_API_KEY", None),
        getattr(settings, "OPENROUTER_API_KEY", None),
        getattr(settings, "OPENAI_API_KEY", None),
        getattr(settings, "VIRUSTOTAL_API_KEY", None),
        getattr(settings, "SHODAN_API_KEY", None),
        getattr(settings, "ABUSEIPDB_API_KEY", None),
        getattr(settings, "AMACTI_API_TOKEN", None),
        getattr(settings, "AMACTI_ADMIN_TOKEN", None),
        getattr(settings, "LANGFUSE_SECRET_KEY", None),
    ]
    auth_tokens = getattr(settings, "AMACTI_AUTH_TOKENS", None)
    if auth_tokens:
        for entry in str(auth_tokens).split(","):
            tok = entry.split(":", 1)[0].strip()
            if tok:
                candidates.append(tok)
    cleaned = [str(c).strip() for c in candidates if c and str(c).strip() and len(str(c).strip()) >= 4]
    # Scrub longest first to avoid partial prefix leftovers
    return tuple(sorted(set(cleaned), key=len, reverse=True))


def redact_secrets_in_text(text: Optional[str]) -> str:
    """Scrub known secret patterns and active configured credentials from free-form text."""
    if not text:
        return ""
    out = str(text)
    for secret_val in _active_configured_secrets():
        if secret_val in out:
            out = out.replace(secret_val, "[REDACTED]")
    out = _SECRET_VALUE_PATTERNS[0].sub("[REDACTED]", out)
    out = _SECRET_VALUE_PATTERNS[1].sub("[REDACTED]", out)
    out = _SECRET_VALUE_PATTERNS[2].sub(r"\1[REDACTED]", out)
    out = _SECRET_VALUE_PATTERNS[3].sub(r"\1[REDACTED]", out)
    return out
