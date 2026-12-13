import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.auth import create_token, decode_token, hash_password, verify_password
from app.core.config import DEFAULT_JWT_SECRET, Settings


def _settings(**kw) -> Settings:
    return Settings(_env_file=None, **kw)


def test_hash_and_verify():
    h = hash_password("riktig-passord")
    assert verify_password("riktig-passord", h)
    assert not verify_password("feil-passord", h)


def test_missing_hash_never_verifies():
    assert not verify_password("anything", None)


def test_over_long_password_is_rejected_without_crash():
    h = hash_password("x" * 72)
    assert not verify_password("x" * 73, h)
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
