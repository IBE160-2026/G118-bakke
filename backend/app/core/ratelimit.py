"""In-memory rate limits (AD-20). Assumes one backend instance.

Keyed on identity (email, user id) or global; only sign-up is also keyed on the client IP
(AD-6, Story 1.6), where the global cap is the bound that holds if the IP is shared or spoofed.
"""

import ipaddress
import math
import time
from collections.abc import Callable
from dataclasses import dataclass, field

from fastapi import Request

from app.core.errors import ApiError, ErrorCode


@dataclass
class _Window:
    start: float
    count: int = 0


@dataclass
class RateLimiter:
    """Fixed-window counter per key."""

    limit: int
    window_seconds: float
    clock: Callable[[], float] = time.monotonic
    _windows: dict[str, _Window] = field(default_factory=dict)

    def _current(self, key: str) -> _Window | None:
        """The live window for this key, or None. Reading never creates or rolls a window."""
        win = self._windows.get(key)
        if win is None or self.clock() - win.start >= self.window_seconds:
            return None
        return win

    def retry_after(self, key: str) -> int:
        win = self._current(key)
        if win is None:
            return 1
        return max(1, math.ceil(self.window_seconds - (self.clock() - win.start)))

    def blocked(self, key: str) -> bool:
        win = self._current(key)
        return win is not None and win.count >= self.limit

    def hit(self, key: str) -> None:
        """Count one event; a window starts at its first hit."""
        win = self._current(key)
        if win is None:
            now = self.clock()
            if len(self._windows) >= 10_000:  # bound memory: drop expired windows
                self._windows = {
                    k: w for k, w in self._windows.items() if now - w.start < self.window_seconds
                }
            win = _Window(start=now)
            self._windows[key] = win
        win.count += 1

    def check_and_hit(self, key: str) -> None:
        """Count one attempt, or raise 429 when the window is full."""
        self.raise_if_blocked(key)
        self.hit(key)

    def raise_if_blocked(self, key: str) -> None:
        if self.blocked(key):
            raise rate_limited(self.retry_after(key))

    def reset(self, key: str | None = None) -> None:
        if key is None:
            self._windows.clear()
        else:
            self._windows.pop(key, None)


def rate_limited(retry_after: int) -> ApiError:
    return ApiError(429, ErrorCode.rate_limited, "Too many requests", headers={"Retry-After": str(retry_after)})


# Failed logins per normalized email; all login attempts globally; demo sessions globally.
login_failures_per_email = RateLimiter(limit=5, window_seconds=15 * 60)
login_attempts_global = RateLimiter(limit=30, window_seconds=60)
demo_logins_global = RateLimiter(limit=60, window_seconds=60)
# AI drafts per user id; all demo visitors share the demo user's bucket.
ai_drafts_per_user = RateLimiter(limit=30, window_seconds=10 * 60)
# Sign-up attempts per client IP and globally (every attempt counts, also a taken email).
register_attempts_per_ip = RateLimiter(limit=10, window_seconds=60 * 60)
register_attempts_global = RateLimiter(limit=50, window_seconds=60 * 60)

ALL_LIMITERS = (
    login_failures_per_email,
    login_attempts_global,
    demo_logins_global,
    ai_drafts_per_user,
    register_attempts_per_ip,
    register_attempts_global,
)
GLOBAL_KEY = "*"


def client_ip(request: Request) -> str:
    """The client's IP for the sign-up limit.

    ``X-Real-IP`` first: Railway's edge sets it to the client's address. A probe on the
    deployed app showed that a client-sent ``X-Forwarded-For`` reaches the backend as its own
    rightmost entry, so that header alone is spoofable there. Then the rightmost
    ``X-Forwarded-For`` entry, then the socket peer (locally the frontend container, so one
    shared bucket). The Next rewrite forwards both headers unchanged. An IPv6 client is keyed
    on its /64, since one client usually holds the whole prefix.
    """
    real = request.headers.get("x-real-ip", "").strip()
    forwarded = request.headers.get("x-forwarded-for", "")
    hops = [hop.strip() for hop in forwarded.split(",") if hop.strip()]
    if real:
        ip = real[:64]
    elif hops:
        ip = hops[-1][:64]
    else:
        ip = request.client.host if request.client else "unknown"
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(addr, ipaddress.IPv6Address):
        if addr.ipv4_mapped is not None:
            return str(addr.ipv4_mapped)
        return str(ipaddress.ip_network(f"{addr}/64", strict=False))
    return str(addr)


def reset_all() -> None:
    for limiter in ALL_LIMITERS:
        limiter.reset()
