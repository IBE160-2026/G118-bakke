"""Sleep queries. Every lookup that serves a route is scoped to ``child_id`` (AD-5).

The repository never decides overlap: ``overlapping_candidates`` only pre-selects a
superset (inclusive bounds) for ``domain.find_conflict`` (AD-8).
"""

import uuid
from datetime import datetime

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children.models import Child
from app.modules.sleep.models import SleepEntry


async def lock_child(session: AsyncSession, child_id: uuid.UUID) -> bool:
    """``SELECT … FOR NO KEY UPDATE`` on the child row; serializes every sleep write of one child.

    NO KEY UPDATE (not FOR UPDATE) so FK inserts into other child-owned tables (FOR KEY SHARE)
    are not blocked. False when the child no longer exists.
    """
    stmt = select(Child.id).where(Child.id == child_id).with_for_update(key_share=True)
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def get_any_child(session: AsyncSession, sleep_id: uuid.UUID) -> SleepEntry | None:
    """Lookup by id across children: only for the AD-26 client-id check."""
    stmt = select(SleepEntry).where(SleepEntry.id == sleep_id).execution_options(populate_existing=True)
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_for_child(session: AsyncSession, child_id: uuid.UUID, sleep_id: uuid.UUID) -> SleepEntry | None:
    stmt = (
        select(SleepEntry)
        .where(SleepEntry.id == sleep_id, SleepEntry.child_id == child_id)
        .execution_options(populate_existing=True)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def overlapping_candidates(
    session: AsyncSession, child_id: uuid.UUID, started_at: datetime, ended_at: datetime | None
) -> list[SleepEntry]:
    """The child's sleeps that could meet ``[started_at, ended_at)``; a superset (inclusive bounds)."""
    conditions = [SleepEntry.child_id == child_id, or_(SleepEntry.ended_at.is_(None), SleepEntry.ended_at >= started_at)]
    if ended_at is not None:
        conditions.append(SleepEntry.started_at <= ended_at)
    stmt = select(SleepEntry).where(*conditions).order_by(SleepEntry.started_at, SleepEntry.id)
    return list((await session.execute(stmt)).scalars())


async def add(session: AsyncSession, entry: SleepEntry) -> SleepEntry:
    session.add(entry)
    await session.flush()
    await session.refresh(entry)
    return entry


async def delete_for_child(session: AsyncSession, child_id: uuid.UUID, sleep_id: uuid.UUID) -> None:
    await session.execute(delete(SleepEntry).where(SleepEntry.id == sleep_id, SleepEntry.child_id == child_id))
