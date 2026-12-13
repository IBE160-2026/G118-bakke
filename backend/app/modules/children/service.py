import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import unauthorized
from app.core.errors import ApiError, ErrorCode
from app.modules.children import repository
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate, ChildUpdate


async def create_child(session: AsyncSession, user_id: uuid.UUID, data: ChildCreate) -> Child:
    """Create a child for ``user_id``. Does not commit (the router or the seed does).

    No AD-26 check here: ``POST /api/children`` goes through ``create_or_replay``. A
    ``data.id`` that exists already fails the insert (unique violation).
    """
    child = Child(
        id=data.id or uuid.uuid4(),
        user_id=user_id,
        name=data.name,
        birth_date=data.birth_date,
        nickname=data.nickname,
        comment=data.comment,
    )
    return await repository.add(session, child)


def _replay(stored: Child, user_id: uuid.UUID) -> Child:
    """AD-26: a known client id returns the stored child of the same user, else 409."""
    if stored.user_id != user_id:
        raise ApiError(409, ErrorCode.conflict, "Id is already used")
    return stored


async def create_or_replay(session: AsyncSession, user_id: uuid.UUID, data: ChildCreate) -> tuple[Child, bool]:
    """The ``POST /api/children`` write. Returns ``(child, created)``; ``created`` is False for a retry.

    A retry returns the stored child as it is now and ignores the payload. Does not commit.
    """
    if data.id is not None:
        if (stored := await repository.get_any_user(session, data.id)) is not None:
            return _replay(stored, user_id), False
        if not await repository.lock_user(session, user_id):
            raise unauthorized()
        # A concurrent retry with the same id waited on the lock; it now sees the committed row.
        if (stored := await repository.get_any_user(session, data.id)) is not None:
            return _replay(stored, user_id), False
    return await create_child(session, user_id, data), True


async def update_child(session: AsyncSession, child: Child, data: ChildUpdate) -> Child:
    """Change only the fields the request sent. ``child`` is already owned (require_owned_child).

    Does not commit (the router does).
    """
    for field in data.model_fields_set:
        setattr(child, field, getattr(data, field))
    await session.flush()
    return child


async def list_children(session: AsyncSession, user_id: uuid.UUID) -> list[Child]:
    return await repository.list_for_user(session, user_id)


async def delete_all_for_user(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Used by the demo seed only. Does not commit."""
    await repository.delete_for_user(session, user_id)
