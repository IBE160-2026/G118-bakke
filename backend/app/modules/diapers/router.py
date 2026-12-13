import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_owned_child, require_same_origin
from app.core.db import get_session
from app.modules.children.models import Child
from app.modules.diapers import service
from app.modules.diapers.schemas import DiaperCreate, DiaperResponse

# No list or read route here: the overview endpoint reads diapers. No PATCH: a wrong diaper
# is deleted and logged again (FR-20).
router = APIRouter(prefix="/api/children/{child_id}/diapers", tags=["diapers"])


@router.post(
    "",
    response_model=DiaperResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_same_origin)],
    responses={status.HTTP_200_OK: {"model": DiaperResponse, "description": "Retry of a stored diaper (AD-26)"}},
)
async def create_diaper(
    body: DiaperCreate,
    response: Response,
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> DiaperResponse:
    entry, created = await service.create_diaper(session, child.id, body)
    await session.commit()
    if not created:
        response.status_code = status.HTTP_200_OK
    return DiaperResponse.model_validate(entry)


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_same_origin)])
async def delete_diaper(
    id: uuid.UUID,  # noqa: A002  (the documented path segment is {id})
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await service.delete_diaper(session, child.id, id)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
