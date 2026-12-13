"""Sleep writes (AD-8, AD-9, AD-26). Nothing here commits; the router (or the seed) does.

Every write that sets an interval locks the child row first, so two writes for one child
never check overlap against a stale view. The exclusion constraint is the backstop.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, ErrorCode
from app.modules.sleep import domain, repository
from app.modules.sleep.models import SleepEntry
from app.modules.sleep.schemas import SleepCreate, SleepUpdate

FUTURE_TOLERANCE = timedelta(minutes=5)


def now() -> datetime:
    """The server clock; the one helper tests patch."""
    return datetime.now(UTC)


def _iso(value: datetime | None) -> str | None:
    return None if value is None else value.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _check_times(started_at: datetime, ended_at: datetime | None, *, given: tuple[str, ...]) -> None:
    """422 rules: end after start, then nothing given later than now + 5 min."""
    if ended_at is not None and ended_at <= started_at:
        raise ApiError(
            422,
            ErrorCode.sleep_end_before_start,
            "ended_at must be after started_at",
            fields={"ended_at": "Must be after started_at"},
        )
    latest = now() + FUTURE_TOLERANCE
    values = {"started_at": started_at, "ended_at": ended_at}
    future = {name: "Is in the future" for name in given if (v := values[name]) is not None and v > latest}
    if future:
        raise ApiError(422, ErrorCode.in_future, "Time is in the future", fields=future)


async def _lock_child(session: AsyncSession, child_id: uuid.UUID) -> None:
    if not await repository.lock_child(session, child_id):
        raise ApiError(404, ErrorCode.not_found, "Child not found")


def _replay(stored: SleepEntry, child_id: uuid.UUID) -> SleepEntry:
    """AD-26: a known client id returns the stored entry for its own child, else 409."""
    if stored.child_id != child_id:
        raise ApiError(409, ErrorCode.conflict, "Id is already used")
    return stored


async def _ensure_no_conflict(
    session: AsyncSession,
    child_id: uuid.UUID,
    candidate_id: uuid.UUID | None,
    started_at: datetime,
    ended_at: datetime | None,
) -> None:
    """The one conflict search per write, over the child's other sleeps. Call with the child locked."""
    candidates = await repository.overlapping_candidates(session, child_id, started_at, ended_at)
    conflict = domain.find_conflict(candidate_id, started_at, ended_at, candidates)
    if conflict is not None:
        details: dict[str, Any] = {
            "conflict": {
                "id": str(conflict.id),
                "started_at": _iso(conflict.started_at),
                "ended_at": _iso(conflict.ended_at),
            }
        }
        raise ApiError(409, ErrorCode.sleep_overlap, "Sleep interval overlaps another sleep", details=details)


async def create_sleep(session: AsyncSession, child_id: uuid.UUID, data: SleepCreate) -> tuple[SleepEntry, bool]:
    """Create a sleep for an owned child. Returns ``(entry, created)``; ``created`` is False for a retry."""
    if data.id is not None and (stored := await repository.get_any_child(session, data.id)) is not None:
        return _replay(stored, child_id), False

    given = ("started_at", "ended_at") if data.ended_at is not None else ("started_at",)
    _check_times(data.started_at, data.ended_at, given=given)

    await _lock_child(session, child_id)
    # A concurrent retry with the same id waited on the lock; it now sees the committed row.
    if data.id is not None and (stored := await repository.get_any_child(session, data.id)) is not None:
        return _replay(stored, child_id), False

    await _ensure_no_conflict(session, child_id, data.id, data.started_at, data.ended_at)
    entry = SleepEntry(
        id=data.id or uuid.uuid4(),
        child_id=child_id,
        started_at=data.started_at,
        ended_at=data.ended_at,
        quality=data.quality.value,
    )
    return await repository.add(session, entry), True


async def update_sleep(
    session: AsyncSession, child_id: uuid.UUID, sleep_id: uuid.UUID, data: SleepUpdate
) -> SleepEntry:
    """Complete an open sleep and/or set its quality (AD-9). An empty patch is a no-op."""
    changes = data.model_dump(exclude_unset=True)
    await _lock_child(session, child_id)
    entry = await repository.get_for_child(session, child_id, sleep_id)
    if entry is None:
        raise ApiError(404, ErrorCode.not_found, "Sleep not found")

    if "ended_at" in changes:
        ended_at: datetime = changes["ended_at"]
        if entry.ended_at is not None:
            if ended_at != entry.ended_at:
                raise ApiError(409, ErrorCode.sleep_already_completed, "Sleep is already completed")
        else:
            _check_times(entry.started_at, ended_at, given=("ended_at",))
            # Defensive check of the final interval (AD-8): cannot fire while the invariant holds,
            # since [s, e) is inside [s, +inf). Keep it and the lock; they guard every write path.
            await _ensure_no_conflict(session, child_id, entry.id, entry.started_at, ended_at)
            entry.ended_at = ended_at

    if "quality" in changes:
        entry.quality = domain.Quality(changes["quality"]).value

    await session.flush()
    return entry


async def delete_sleep(session: AsyncSession, child_id: uuid.UUID, sleep_id: uuid.UUID) -> None:
    """Idempotent: a sleep that is already gone is not an error (AD-9).

    Takes the child lock too, so a concurrent PATCH sees the row gone (404) instead of a stale update.
    """
    await _lock_child(session, child_id)
    await repository.delete_for_child(session, child_id, sleep_id)
