import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.auth import create_token, decode_token, hash_password, verify_password
from app.core.config import DEFAULT_JWT_SECRET, Settings


@pytest.fixture(autouse=True)
def _no_env(monkeypatch):
    # _env_file=None skips .env, but OS variables still apply; clear the ones under test.
    for name in ("APP_ENV", "JWT_SECRET", "ACCESS_TOKEN_EXPIRE_MINUTES"):
        monkeypatch.delenv(name, raising=False)


def _settings(**kw) -> Settings:
    return Settings(_env_file=None, **kw)


async def test_hash_and_verify():
    h = hash_password("riktig-passord")
    assert await verify_password("riktig-passord", h)
    assert not await verify_password("feil-passord", h)


async def test_missing_hash_never_verifies():
    assert not await verify_password("anything", None)


async def test_over_long_password_is_rejected_without_crash():
    h = hash_password("x" * 72)
    assert not await verify_password("x" * 73, h)
    with pytest.raises(ValueError):
        hash_password("x" * 73)


def test_token_roundtrip_and_tamper():
    s = _settings()
    uid = uuid.uuid4()
    token = create_token(uid, s)
    assert decode_token(token, s) == uid
    assert decode_token(token + "x", s) is None
    assert decode_token(token, _settings(jwt_secret="another-secret-that-is-at-least-32-bytes")) is None


def test_expired_token_is_rejected():
    s = _settings()
    old = jwt.encode({"sub": str(uuid.uuid4()), "exp": datetime.now(UTC) - timedelta(minutes=1)}, s.jwt_secret, "HS256")
    assert decode_token(old, s) is None


@pytest.mark.parametrize("secret", ["", "  ", DEFAULT_JWT_SECRET, "too-short-secret"])
def test_production_requires_a_real_secret(secret):
    with pytest.raises(ValueError, match="JWT_SECRET"):
        _settings(app_env="production", jwt_secret=secret)


def test_production_with_secret_and_local_default_are_fine():
    assert _settings(app_env="production", jwt_secret="a-long-random-secret-of-at-least-32-bytes").app_env == "production"
    assert _settings().jwt_secret == DEFAULT_JWT_SECRET


def test_secret_is_normalised_once_for_guard_and_signing():
    padded = "  a-long-random-secret-of-at-least-32-bytes\n"
    s = _settings(app_env="production", jwt_secret=padded)
    assert s.jwt_secret == padded.strip()
    uid = uuid.uuid4()
    assert decode_token(create_token(uid, s), _settings(jwt_secret=padded.strip())) == uid


@pytest.mark.parametrize("minutes", [0, -5])
def test_session_lifetime_must_be_positive(minutes):
    with pytest.raises(ValueError):
        _settings(access_token_expire_minutes=minutes)
