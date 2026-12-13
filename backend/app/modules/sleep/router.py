import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_owned_child, require_same_origin
from app.core.db import get_session
from app.modules.children.models import Child
from app.modules.sleep import service
from app.modules.sleep.models import SleepEntry
from app.modules.sleep.schemas import SleepCreate, SleepResponse, SleepUpdate

# No list or read route here: the overview endpoint (Story 2.2) reads sleeps.
router = APIRouter(prefix="/api/children/{child_id}/sleeps", tags=["sleep"])


@router.post(
    "",
    response_model=SleepResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_same_origin)],
    responses={status.HTTP_200_OK: {"model": SleepResponse, "description": "Retry of a stored sleep (AD-26)"}},
)
async def create_sleep(
    body: SleepCreate,
    response: Response,
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> SleepEntry:
    entry, created = await service.create_sleep(session, child.id, body)
    await session.commit()
    if not created:
        response.status_code = status.HTTP_200_OK
    return entry


@router.patch("/{id}", response_model=SleepResponse, dependencies=[Depends(require_same_origin)])
async def update_sleep(
    id: uuid.UUID,  # noqa: A002  (the documented path segment is {id})
    body: SleepUpdate,
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> SleepEntry:
    entry = await service.update_sleep(session, child.id, id, body)
    await session.commit()
    return entry


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_same_origin)])
async def delete_sleep(
    id: uuid.UUID,  # noqa: A002
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await service.delete_sleep(session, child.id, id)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
