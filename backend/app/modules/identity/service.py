import asyncio
import re

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import ratelimit
from app.core.auth import hash_password, password_too_long, verify_password
from app.core.errors import ApiError, ErrorCode
from app.modules.identity import repository
from app.modules.identity.models import User

DEMO_EMAIL = "demo@barneloggen.local"
MAX_EMAIL_LENGTH = 320
MIN_PASSWORD_LENGTH = 8
# A local part and a domain, no spaces; deliverability is not checked (no email is sent).
_EMAIL_SHAPE = re.compile(r"[^@\s]+@[^@\s]+")


class UserExistsError(Exception):
    pass


class InvalidAccountInput(ValueError):
    """A sign-up value breaks the account rules; ``field`` is ``email`` or ``password``."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field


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
    """Create a Real Account: the one rule set for `cli create-user` and sign-up. Does not commit.

    Raises ``InvalidAccountInput`` (a ValueError naming the field) or ``UserExistsError``.
    """
    key = normalize_email(email)
    if "\x00" in key or not _EMAIL_SHAPE.fullmatch(key):
        raise InvalidAccountInput("email", "A valid email address is required")
    if len(key) > MAX_EMAIL_LENGTH:
        raise InvalidAccountInput("email", f"The email address must be at most {MAX_EMAIL_LENGTH} characters")
    if len(password) < MIN_PASSWORD_LENGTH:
        raise InvalidAccountInput("password", f"The password must be at least {MIN_PASSWORD_LENGTH} characters")
    if password_too_long(password):
        raise InvalidAccountInput("password", "The password must be at most 72 bytes")
    if key == DEMO_EMAIL or await repository.get_by_email(session, key) is not None:
        raise UserExistsError(key)
    # bcrypt runs in a worker thread so a sign-up never blocks the event loop.
    password_hash = await asyncio.to_thread(hash_password, password)
    return await repository.add(session, User(email=key, password_hash=password_hash, is_demo=False))


def _email_taken() -> ApiError:
    return ApiError(
        409, ErrorCode.conflict, "An account with this email already exists", fields={"email": "Already registered"}
    )


async def register(session: AsyncSession, email: str, password: str, client_ip: str) -> User:
    """Create and commit a Real Account from the sign-up form (AD-6), or raise 409/422/429.

    Every attempt counts against the per-IP and the global limit before any lookup or hash,
    so the limits also bound email probing and bcrypt cost.
    """
    ratelimit.register_attempts_per_ip.raise_if_blocked(client_ip)
    ratelimit.register_attempts_global.check_and_hit(ratelimit.GLOBAL_KEY)
    ratelimit.register_attempts_per_ip.hit(client_ip)

    try:
        user = await create_user(session, email, password)
        await session.commit()
    except InvalidAccountInput as exc:
        raise ApiError(422, ErrorCode.validation_error, "Request validation failed", fields={exc.field: str(exc)}) from exc
    except UserExistsError as exc:
        raise _email_taken() from exc
    except IntegrityError as exc:
        # A parallel sign-up with the same email won the unique index.
        await session.rollback()
        raise _email_taken() from exc
    return user
