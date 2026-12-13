from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import ratelimit
from app.core.auth import hash_password, password_too_long, verify_password
from app.core.errors import ApiError, ErrorCode
from app.modules.identity import repository
from app.modules.identity.models import User

DEMO_EMAIL = "demo@barneloggen.local"
MAX_EMAIL_LENGTH = 320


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
    # An email that is already locked out costs nothing more, not even a slot in the global cap.
    ratelimit.login_failures_per_email.raise_if_blocked(key)
    ratelimit.login_attempts_global.check_and_hit(ratelimit.GLOBAL_KEY)
    # Count the failure before the slow hash check, so parallel guesses cannot all slip under
    # the per-email cap; a success clears it again.
    ratelimit.login_failures_per_email.hit(key)

    user = None
    if "\x00" not in key and len(key) <= MAX_EMAIL_LENGTH:  # Postgres text cannot hold NUL
        user = await repository.get_by_email(session, key)
    password_hash = user.password_hash if user is not None and not user.is_demo else None
    if not await verify_password(password, password_hash) or user is None:
        raise _invalid_credentials()

    ratelimit.login_failures_per_email.reset(key)
    return user


async def demo_user(session: AsyncSession) -> User:
    ratelimit.demo_logins_global.check_and_hit(ratelimit.GLOBAL_KEY)
    user = await repository.get_demo(session)
    if user is None:  # reset-demo runs at startup, so this only happens on a broken setup
        # The full demo reset, so the demo child exists too and "Prøv demo" never lands on /barn/ny.
        from app.seed.demo import reset_demo_in  # local import: the seed imports this module

        try:
            user = await reset_demo_in(session)
            await session.commit()
        except IntegrityError:
            # A parallel first tap created it; use that one.
            await session.rollback()
            user = await repository.get_demo(session)
            if user is None:
                raise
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
    if not key or "@" not in key or "\x00" in key:
        raise ValueError("A valid email address is required")
    if len(key) > MAX_EMAIL_LENGTH:
        raise ValueError(f"The email address must be at most {MAX_EMAIL_LENGTH} characters")
    if len(password) < 8:
        raise ValueError("The password must be at least 8 characters")
    if password_too_long(password):
        raise ValueError("The password must be at most 72 bytes")
    if key == DEMO_EMAIL or await repository.get_by_email(session, key) is not None:
        raise UserExistsError(key)
    return await repository.add(session, User(email=key, password_hash=hash_password(password), is_demo=False))
