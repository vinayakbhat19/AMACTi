import hmac
from typing import Dict, Literal, Optional
from fastapi import Depends, Header, HTTPException, WebSocket, status
from pydantic import BaseModel
from backend.app.config import settings


class AuthPrincipal(BaseModel):
    user_id: str
    role: Literal["analyst", "admin"] = "analyst"


def _configured_token_map() -> Dict[str, AuthPrincipal]:
    """Build active token -> principal lookup from settings without default fallback secrets."""
    token_map: Dict[str, AuthPrincipal] = {}

    if settings.AMACTI_AUTH_TOKENS:
        for entry in settings.AMACTI_AUTH_TOKENS.split(","):
            parts = [p.strip() for p in entry.split(":") if p.strip()]
            if len(parts) >= 2:
                tok = parts[0]
                uid = parts[1]
                role = parts[2].lower() if len(parts) >= 3 and parts[2].lower() in ("analyst", "admin") else "analyst"
                token_map[tok] = AuthPrincipal(user_id=uid, role=role)

    if settings.AMACTI_API_TOKEN and settings.AMACTI_API_TOKEN.strip():
        token_map[settings.AMACTI_API_TOKEN.strip()] = AuthPrincipal(user_id="analyst", role="analyst")

    if settings.AMACTI_ADMIN_TOKEN and settings.AMACTI_ADMIN_TOKEN.strip():
        token_map[settings.AMACTI_ADMIN_TOKEN.strip()] = AuthPrincipal(user_id="admin", role="admin")

    return token_map


def extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization or not isinstance(authorization, str):
        return None
    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def resolve_token(token: Optional[str]) -> Optional[AuthPrincipal]:
    """Validate token in constant time; returns None (fail-closed) when unconfigured or invalid."""
    if not token:
        return None
    token_map = _configured_token_map()
    if not token_map:
        return None

    matched_principal: Optional[AuthPrincipal] = None
    for candidate, principal in token_map.items():
        if hmac.compare_digest(token, candidate):
            matched_principal = principal
    return matched_principal


def require_authenticated_user(
    authorization: Optional[str] = Header(default=None)
) -> AuthPrincipal:
    """FastAPI REST dependency requiring a valid Bearer token."""
    token = extract_bearer_token(authorization)
    principal = resolve_token(token)
    if principal is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return principal


def require_admin_user(
    principal: AuthPrincipal = Depends(require_authenticated_user),
) -> AuthPrincipal:
    """FastAPI dependency restricting route access to admin principals."""
    if principal.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return principal


def authenticate_websocket(websocket: WebSocket) -> Optional[AuthPrincipal]:
    """Authenticate WebSocket handshake via Bearer header or token query parameter."""
    header_token = extract_bearer_token(websocket.headers.get("authorization"))
    query_token = (websocket.query_params.get("token") or "").strip() or None
    return resolve_token(header_token or query_token)
