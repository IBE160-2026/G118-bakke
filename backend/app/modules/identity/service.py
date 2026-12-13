from sqlalchemy.ext.asyncio import AsyncSession

from app.core import ratelimit
from app.core.auth import hash_password, password_too_long, verify_password
from app.core.errors import ApiError, ErrorCode
from app.modules.identity import repository
from app.modules.identity.models import User

DEMO_EMAIL = "demo@barneloggen.local"


class UserExistsError(Exception):
    pass


def normalize_email(email: str) -> str:
    return email.strip().casefold()


def _invalid_credentials() -> ApiError:
    return ApiError(401, ErrorCode.invalid_credentials, "Wrong email or password")


async def authenticate(session: AsyncSession, email: str, password: str) -> User:
    """Return the Real Account for these credentials, or raise 401/429.

    Unknown email, wrong password, the demo user and over-long passwords all fail the same way.
    """
    key = normalize_email(email)
    ratelimit.login_attempts_global.check_and_hit(ratelimit.GLOBAL_KEY)
    ratelimit.login_failures_per_email.raise_if_blocked(key)

    user = await repository.get_by_email(session, key)
    password_hash = user.password_hash if user is not None and not user.is_demo else None
    if not verify_password(password, password_hash) or user is None:
        ratelimit.login_failures_per_email.hit(key)
        raise _invalid_credentials()

    ratelimit.login_failures_per_email.reset(key)
    return user


async def demo_user(session: AsyncSession) -> User:
    ratelimit.demo_logins_global.check_and_hit(ratelimit.GLOBAL_KEY)
    user = await repository.get_demo(session)
    if user is None:  # reset-demo runs at startup, so this only happens on a broken setup
        user = await ensure_demo_user(session)
        await session.commit()
    return user


async def ensure_demo_user(session: AsyncSession) -> User:
    """Create the single demo user if it is missing. Does not commit."""
    user = await repository.get_demo(session)
    if user is None:
        user = await repository.add(session, User(email=DEMO_EMAIL, password_hash=None, is_demo=True))
    return user


async def create_user(session: AsyncSession, email: str, password: str) -> User:
    """Create a Real Account (CLI only). Does not commit."""
    key = normalize_email(email)
    if not key or "@" not in key:
        raise ValueError("A valid email address is required")
    if len(password) < 8:
        raise ValueError("The password must be at least 8 characters")
    if password_too_long(password):
        raise ValueError("The password must be at most 72 bytes")
    if key == DEMO_EMAIL or await repository.get_by_email(session, key) is not None:
        raise UserExistsError(key)
    return await repository.add(session, User(email=key, password_hash=hash_password(password), is_demo=False))
