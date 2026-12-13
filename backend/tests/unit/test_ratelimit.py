import pytest

from app.core.errors import ApiError
from app.core.ratelimit import RateLimiter


class Clock:
    def __init__(self) -> None:
        self.t = 0.0

    def __call__(self) -> float:
        return self.t


def test_blocks_after_limit_and_reopens_after_window():
    clock = Clock()
    rl = RateLimiter(limit=2, window_seconds=60, clock=clock)
    rl.check_and_hit("a")
    rl.check_and_hit("a")
    with pytest.raises(ApiError) as exc:
        rl.check_and_hit("a")
    assert exc.value.status_code == 429 and exc.value.headers == {"Retry-After": "60"}
    rl.check_and_hit("b")  # keys are independent
    clock.t = 60
    rl.check_and_hit("a")


def test_reset_clears_one_key():
    rl = RateLimiter(limit=1, window_seconds=60, clock=Clock())
    rl.hit("a")
    assert rl.blocked("a")
    rl.reset("a")
    assert not rl.blocked("a")


def test_reading_never_creates_or_restarts_a_window():
    clock = Clock()
    rl = RateLimiter(limit=1, window_seconds=60, clock=clock)
    assert not rl.blocked("x") and rl.retry_after("x") == 1
    assert rl._windows == {}
    clock.t = 10
    rl.hit("a")  # the window starts at the first hit, not at a check
    clock.t = 40
    assert rl.blocked("a") and rl.retry_after("a") == 30
    clock.t = 70
    assert not rl.blocked("a")
