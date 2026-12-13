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


def _request(headers: dict[str, str], peer: str | None = "10.0.0.9"):
    from starlette.requests import Request

    scope = {
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (peer, 1234) if peer else None,
    }
    return Request(scope)


def test_client_ip_is_the_rightmost_forwarded_hop():
    from app.core.ratelimit import client_ip

    # The left entries come from the client and are not trusted; the proxy appends the real one.
    assert client_ip(_request({"X-Forwarded-For": "1.1.1.1, 203.0.113.7"})) == "203.0.113.7"
    assert client_ip(_request({"X-Forwarded-For": " 203.0.113.7 "})) == "203.0.113.7"


def test_client_ip_prefers_x_real_ip():
    from app.core.ratelimit import client_ip

    headers = {"X-Real-IP": "198.51.100.4", "X-Forwarded-For": "203.0.113.9"}
    assert client_ip(_request(headers)) == "198.51.100.4"
    assert client_ip(_request({"X-Real-IP": " ", "X-Forwarded-For": "203.0.113.9"})) == "203.0.113.9"


def test_client_ip_falls_back_to_the_peer():
    from app.core.ratelimit import client_ip

    assert client_ip(_request({})) == "10.0.0.9"
    assert client_ip(_request({"X-Forwarded-For": " , "})) == "10.0.0.9"
    assert client_ip(_request({}, peer=None)) == "unknown"


def test_client_ip_keys_ipv6_on_its_64_prefix():
    from app.core.ratelimit import client_ip

    a = client_ip(_request({"X-Forwarded-For": "2001:db8:1:2::1"}))
    b = client_ip(_request({"X-Forwarded-For": "2001:db8:1:2:ffff::9"}))
    assert a == b == "2001:db8:1:2::/64"
    assert client_ip(_request({"X-Forwarded-For": "2001:db8:1:3::1"})) != a
    assert client_ip(_request({"X-Forwarded-For": "::ffff:203.0.113.7"})) == "203.0.113.7"
