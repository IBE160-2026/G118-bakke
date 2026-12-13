import re
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime, BeforeValidator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_owned_child
from app.core.db import get_session
from app.modules.overview import service
from app.modules.overview.schemas import OverviewResponse

# Read-only GET: no same-origin check. Reads sleeps and meals only via their repositories (service).
router = APIRouter(prefix="/api/children/{child_id}/overview", tags=["overview"])

_NUMBER = re.compile(r"^\s*[-+]?(\d+(\.\d*)?|\.\d+)\s*$")


def _iso_text_only(value: object) -> object:
    """ISO-8601 text only: Pydantic would otherwise read a bare number as a Unix time."""
    if isinstance(value, str) and _NUMBER.match(value):
        raise ValueError("Use an ISO-8601 date-time with an offset")
    return value


Instant = Annotated[AwareDatetime, BeforeValidator(_iso_text_only)]


@router.get("", response_model=OverviewResponse)
async def get_overview(
    window_from: Annotated[
        Instant, Query(alias="from", description="Window start, inclusive: ISO-8601 date-time with an offset.")
    ],
    to: Annotated[
        Instant,
        Query(
            description=(
                "Window end, exclusive: ISO-8601 date-time with an offset;"
                " must be after from, at most 62 days later."
            )
        ),
    ],
    # Resolved before the query is validated, so another account's child is 404 whatever the query (AD-5).
    child: Any = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> OverviewResponse:
    return await service.get_overview(session, child.id, window_from, to)

