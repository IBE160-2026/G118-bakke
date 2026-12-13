"""Children queries. Every lookup is scoped to the owning user (AD-5)."""

import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children.models import Child


async def get_owned(session: AsyncSession, user_id: uuid.UUID, child_id: uuid.UUID) -> Child | None:
    stmt = select(Child).where(Child.id == child_id, Child.user_id == user_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_for_user(session: AsyncSession, user_id: uuid.UUID) -> list[Child]:
    # created_at first (the active child is the earliest, AD-5); id breaks exact ties.
    stmt = select(Child).where(Child.user_id == user_id).order_by(Child.created_at, Child.id)
    return list((await session.execute(stmt)).scalars())


async def add(session: AsyncSession, child: Child) -> Child:
    session.add(child)
    await session.flush()
    # created_at is set by the database; load it so the response can carry it.
    await session.refresh(child)
    return child


async def delete_for_user(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Delete every child of one user; child-owned rows follow by FK cascade."""
    await session.execute(delete(Child).where(Child.user_id == user_id))
