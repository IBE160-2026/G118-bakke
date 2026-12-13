"""Diaper writes (Epic 7, AD-26). Nothing here commits; the router (or the seed) does.

Create order, as for sleep and meals: client-id lookup → 422 rules → child lock → client-id
re-check → insert. No comment text is logged.
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, ErrorCode
from app.modules.diapers import domain, repository
from app.modules.diapers.models import DiaperEntry
from app.modules.diapers.schemas import DiaperCreate

FUTURE_TOLERANCE = timedelta(minutes=5)


def now() -> datetime:
    """The server clock; the one helper tests patch."""
    return datetime.now(UTC)


def _check(data: DiaperCreate) -> None:
    """422 rules: no colour or consistency on a wet diaper, then nothing later than now + 5 min."""
    if not domain.allows_details(data.kind):
        details = {name: "Only for dirty or both" for name in ("colour", "consistency") if getattr(data, name) is not None}
        if details:
            raise ApiError(422, ErrorCode.validation_error, "Request validation failed", fields=details)
    if data.changed_at > now() + FUTURE_TOLERANCE:
        raise ApiError(422, ErrorCode.in_future, "Time is in the future", fields={"changed_at": "Is in the future"})


def _replay(stored: DiaperEntry, child_id: uuid.UUID) -> DiaperEntry:
    """AD-26: a known client id returns the stored entry for its own child, else 409."""
    if stored.child_id != child_id:
        raise ApiError(409, ErrorCode.conflict, "Id is already used")
    return stored


async def _lock_child(session: AsyncSession, child_id: uuid.UUID) -> None:
    if not await repository.lock_child(session, child_id):
        raise ApiError(404, ErrorCode.not_found, "Child not found")


async def create_diaper(session: AsyncSession, child_id: uuid.UUID, data: DiaperCreate) -> tuple[DiaperEntry, bool]:
    """Create a diaper for an owned child. Returns ``(entry, created)``; ``created`` is False for a retry."""
    if data.id is not None and (stored := await repository.get_any_child(session, data.id)) is not None:
        return _replay(stored, child_id), False

    _check(data)

    await _lock_child(session, child_id)
    # A concurrent retry with the same id waited on the lock; it now sees the committed row.
    if data.id is not None and (stored := await repository.get_any_child(session, data.id)) is not None:
        return _replay(stored, child_id), False

    entry = DiaperEntry(
        id=data.id or uuid.uuid4(),
        child_id=child_id,
        changed_at=data.changed_at,
        kind=data.kind,
        colour=data.colour,
        consistency=data.consistency,
        comment=data.comment,
    )
    return await repository.add(session, entry), True


async def delete_diaper(session: AsyncSession, child_id: uuid.UUID, diaper_id: uuid.UUID) -> None:
    """Idempotent: a diaper that is already gone is not an error. Correction is delete and re-log."""
    await _lock_child(session, child_id)
    await repository.delete_for_child(session, child_id, diaper_id)
