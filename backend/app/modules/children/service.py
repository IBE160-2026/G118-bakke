import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children import repository
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate


async def create_child(session: AsyncSession, user_id: uuid.UUID, data: ChildCreate) -> Child:
    """Create a child for ``user_id``. Does not commit (the router or the seed does)."""
    child = Child(
        user_id=user_id,
        name=data.name,
        birth_date=data.birth_date,
        nickname=data.nickname,
        comment=data.comment,
    )
    return await repository.add(session, child)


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
