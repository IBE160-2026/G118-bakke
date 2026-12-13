from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user, require_owned_child, require_same_origin
from app.core.db import get_session
from app.modules.children import service
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate, ChildResponse, ChildUpdate
from app.modules.identity.models import User

router = APIRouter(prefix="/api/children", tags=["children"])


@router.post(
    "",
    response_model=ChildResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_same_origin)],
    responses={status.HTTP_200_OK: {"model": ChildResponse, "description": "Retry of a stored child (AD-26)"}},
)
async def create_child(
    body: ChildCreate,
    response: Response,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> Child:
    child, created = await service.create_or_replay(session, user.id, body)
    await session.commit()
    if not created:
        response.status_code = status.HTTP_200_OK
    return child


@router.get("", response_model=list[ChildResponse])
async def list_children(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> list[Child]:
    """The signed-in user's children, oldest first. The first one is the active child (AD-5)."""
    return await service.list_children(session, user.id)


@router.get("/{child_id}", response_model=ChildResponse)
async def get_child(child: Child = Depends(require_owned_child)) -> Child:
    return child


@router.patch("/{child_id}", response_model=ChildResponse, dependencies=[Depends(require_same_origin)])
async def update_child(
    body: ChildUpdate,
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> Child:
    """Change the sent fields of an owned child; the others stay as they are."""
    child = await service.update_child(session, child, body)
    await session.commit()
    return child
