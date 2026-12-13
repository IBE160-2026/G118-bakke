"""Diaper queries. Every lookup that serves a route is scoped to ``child_id`` (AD-5).

The overview reads diapers in one statement (one snapshot, AD-25): the child's latest
``changed_at`` and the diapers in the window.
"""

import uuid
from datetime import datetime

from sqlalchemy import and_, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children.models import Child
from app.modules.diapers.models import DiaperEntry


async def lock_child(session: AsyncSession, child_id: uuid.UUID) -> bool:
    """``SELECT … FOR NO KEY UPDATE`` on the child row; serializes every diaper write of one child.

    NO KEY UPDATE so FK inserts into child-owned tables (FOR KEY SHARE) are not blocked.
    False when the child no longer exists.
    """
    stmt = select(Child.id).where(Child.id == child_id).with_for_update(key_share=True)
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def get_any_child(session: AsyncSession, diaper_id: uuid.UUID) -> DiaperEntry | None:
    """Lookup by id across children: only for the AD-26 client-id check."""
    stmt = select(DiaperEntry).where(DiaperEntry.id == diaper_id).execution_options(populate_existing=True)
    return (await session.execute(stmt)).scalar_one_or_none()


async def add(session: AsyncSession, entry: DiaperEntry) -> DiaperEntry:
    session.add(entry)
    await session.flush()
    await session.refresh(entry)
    return entry


async def delete_for_child(session: AsyncSession, child_id: uuid.UUID, diaper_id: uuid.UUID) -> None:
    await session.execute(delete(DiaperEntry).where(DiaperEntry.id == diaper_id, DiaperEntry.child_id == child_id))


async def overview_rows(
    session: AsyncSession, child_id: uuid.UUID, window_from: datetime, window_to: datetime
) -> tuple[datetime | None, list[DiaperEntry]]:
    """``(latest changed_at of any diaper, diapers with window_from <= changed_at < window_to)``.

    One statement: the one-row ``max()`` subquery LEFT JOIN the window's diapers, so there is
    always at least one row. Diapers are ordered by ``(changed_at, id)``.
    """
    latest = (
        select(func.max(DiaperEntry.changed_at).label("last_changed_at"))
        .where(DiaperEntry.child_id == child_id)
        .subquery("latest")
    )
    in_window = and_(
        DiaperEntry.child_id == child_id,
        DiaperEntry.changed_at >= window_from,
        DiaperEntry.changed_at < window_to,
    )
    stmt = (
        select(latest.c.last_changed_at, DiaperEntry)
        .select_from(latest.outerjoin(DiaperEntry, in_window))
        .order_by(DiaperEntry.changed_at, DiaperEntry.id)
        .execution_options(populate_existing=True)
    )
    rows = (await session.execute(stmt)).all()
    last_changed_at = rows[0].last_changed_at if rows else None
    return last_changed_at, [row.DiaperEntry for row in rows if row.DiaperEntry is not None]
