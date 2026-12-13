"""Passwords, session tokens and the current-user dependency (AD-6).

The session is an HS256 JWT in the httpOnly cookie ``bl_session``.
"""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.core.errors import ApiError, ErrorCode

SESSION_COOKIE = "bl_session"
_ALGORITHM = "HS256"
_BCRYPT_MAX_BYTES = 72
# Verified against when the email is unknown, so both paths cost one bcrypt check.
_DUMMY_HASH = bcrypt.hashpw(b"barneloggen-dummy-password", bcrypt.gensalt()).decode()


def password_too_long(password: str) -> bool:
    return len(password.encode()) > _BCRYPT_MAX_BYTES


def hash_password(password: str) -> str:
    if password_too_long(password):
        raise ValueError("Password is longer than 72 bytes")
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


async def verify_password(password: str, password_hash: str | None) -> bool:
    """Constant-ish time check; False for a missing hash or an over-long password.

    bcrypt runs in a worker thread so a login never blocks the event loop.
    """
    candidate = password.encode()[:_BCRYPT_MAX_BYTES]
    ok = await asyncio.to_thread(bcrypt.checkpw, candidate, (password_hash or _DUMMY_HASH).encode())
    return ok and password_hash is not None and not password_too_long(password)


def create_token(user_id: uuid.UUID, settings: Settings) -> str:
    exp = datetime.now(UTC) + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.jwt_secret, algorithm=_ALGORITHM)


def decode_token(token: str, settings: Settings) -> uuid.UUID | None:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[_ALGORITHM], options={"require": ["exp", "sub"]})
        return uuid.UUID(str(payload["sub"]))
    except (jwt.PyJWTError, ValueError):
        return None


def set_session_cookie(response: Response, user_id: uuid.UUID, settings: Settings) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        create_token(user_id, settings),
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        samesite="lax",
        secure=settings.app_env != "local",
        path="/",
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        SESSION_COOKIE, httponly=True, samesite="lax", secure=settings.app_env != "local", path="/"
    )


def require_same_origin(request: Request) -> None:
    """Refuse auth POSTs sent from another site (login CSRF, forced sign-out).

    Browsers mark every request with Sec-Fetch-Site; the Next rewrite passes it through.
    Clients without it (curl, tests) are not browsers and carry no ambient cookie risk.
    """
    site = request.headers.get("sec-fetch-site")
    if site is not None and site not in ("same-origin", "none"):
        raise ApiError(403, ErrorCode.unauthorized, "Cross-site request refused")


def unauthorized() -> ApiError:
    return ApiError(401, ErrorCode.unauthorized, "Not signed in")


async def current_user(
    request: Request,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
):
    """Resolve the signed-in user from the session cookie, or 401 ``unauthorized``."""
    from app.modules.identity import repository  # local import: core must not depend on slices at import time

    token = request.cookies.get(SESSION_COOKIE)
    user_id = decode_token(token, settings) if token else None
    if user_id is None:
        raise unauthorized()
    user = await repository.get_by_id(session, user_id)
    if user is None:
        raise unauthorized()
    return user


async def require_owned_child(
    child_id: uuid.UUID,
    user=Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    """Resolve ``{child_id}`` to a child the signed-in user owns, or 404 ``not_found`` (AD-5).

    Every child-scoped route depends on this. A child of another account and an unknown id
    answer the same way, so ids of other accounts cannot be probed.
    """
    from app.modules.children import repository  # local import, as in current_user

    child = await repository.get_owned(session, user.id, child_id)
    if child is None:
        raise ApiError(404, ErrorCode.not_found, "Child not found")
    return child
