from __future__ import annotations

import re
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from .config import Settings

SAFE_UPLOAD_RE = re.compile(r"^[a-zA-Z0-9_-]+\.webp$")


def is_admin_allowed(request: Request, settings: Settings) -> bool:
    if not settings.is_ha_mode and settings.allow_direct_admin:
        return True
    ingress_path = (request.headers.get("x-ingress-path") or "").strip()
    if not ingress_path:
        return False
    client_host = request.client.host if request.client else ""
    return client_host in settings.trusted_ingress_ips


def require_admin(request: Request) -> None:
    settings: Settings = request.app.state.settings
    if not is_admin_allowed(request, settings):
        raise HTTPException(
            status_code=403,
            detail="Bu işlem yalnızca Home Assistant Ingress üzerinden yapılabilir.",
        )


def is_safe_upload_filename(filename: str) -> bool:
    return bool(SAFE_UPLOAD_RE.match(filename))


class SlidingWindowRateLimiter:
    """In-memory per-IP rate limiter for guest order submissions."""

    def __init__(self, max_requests: int = 10, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        if len(self._hits) > 256:
            stale_keys = [
                k for k, q in self._hits.items()
                if not q or q[-1] <= cutoff
            ]
            for stale_key in stale_keys:
                del self._hits[stale_key]
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            return False
        bucket.append(now)
        return True
