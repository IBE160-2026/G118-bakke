"""Children queries. Every lookup that serves a read is scoped to the owning user (AD-5);
``get_any_user`` only backs the AD-26 client-id check of a create."""

import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children.models import Child
from app.modules.identity.models import User


async def lock_user(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """``SELECT … FOR NO KEY UPDATE`` on the owning user row; serializes child creates with a client id.

    NO KEY UPDATE (not FOR UPDATE) so FK inserts into ``children`` (FOR KEY SHARE) are not
    blocked. False when the user no longer exists.
    """
    stmt = select(User.id).where(User.id == user_id).with_for_update(key_share=True)
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def get_any_user(session: AsyncSession, child_id: uuid.UUID) -> Child | None:
    """Lookup by id across users: only for the AD-26 client-id check."""
    stmt = select(Child).where(Child.id == child_id).execution_options(populate_existing=True)
    return (await session.execute(stmt)).scalar_one_or_none()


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
