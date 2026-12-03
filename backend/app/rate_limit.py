import math
import threading
import time
from collections import defaultdict, deque
from typing import Callable, Deque, Dict, Tuple
from fastapi import Depends, HTTPException, status
from backend.app.auth import AuthPrincipal, require_authenticated_user
from backend.app.config import settings


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._buckets: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, scope: str, key: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
        if limit <= 0 or window_seconds <= 0:
            return True, 0
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket_key = (scope, key)
        with self._lock:
            q = self._buckets[bucket_key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(math.ceil(q[0] + window_seconds - now)))
                return False, retry_after
            q.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(scope: str, limit_getter: Callable[[], int]):
    """FastAPI dependency enforcing a sliding-window per-principal rate limit."""
    def _dependency(
        principal: AuthPrincipal = Depends(require_authenticated_user),
    ) -> None:
        limit = limit_getter()
        window = settings.RATE_LIMIT_WINDOW_SECONDS
        allowed, retry_after = rate_limiter.check(scope, f"user:{principal.user_id}", limit, window)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {scope}. Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )
    return _dependency


def check_websocket_rate_limit(principal: AuthPrincipal) -> Tuple[bool, int]:
    return rate_limiter.check(
        "investigate_ws",
        f"user:{principal.user_id}",
        settings.RATE_LIMIT_INVESTIGATE_PER_MIN,
        settings.RATE_LIMIT_WINDOW_SECONDS,
    )
