"""In-memory, identity-keyed rate limits (AD-20). Assumes one backend instance; never IP-keyed."""

import math
import time
from collections.abc import Callable
from dataclasses import dataclass, field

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

    def _window(self, key: str) -> _Window:
        now = self.clock()
        win = self._windows.get(key)
        if win is None or now - win.start >= self.window_seconds:
            win = _Window(start=now)
            self._windows[key] = win
            if len(self._windows) > 10_000:  # bound memory: drop expired windows
                self._windows = {
                    k: w for k, w in self._windows.items() if now - w.start < self.window_seconds
                }
                self._windows[key] = win
        return win

    def retry_after(self, key: str) -> int:
        win = self._window(key)
        return max(1, math.ceil(self.window_seconds - (self.clock() - win.start)))

    def blocked(self, key: str) -> bool:
        return self._window(key).count >= self.limit

    def hit(self, key: str) -> None:
        self._window(key).count += 1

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

ALL_LIMITERS = (login_failures_per_email, login_attempts_global, demo_logins_global)
GLOBAL_KEY = "*"


def reset_all() -> None:
    for limiter in ALL_LIMITERS:
        limiter.reset()
