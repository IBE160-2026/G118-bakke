import uuid
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_owned_child, require_same_origin
from app.core.db import get_session
from app.modules.children.models import Child
from app.modules.meals import service
from app.modules.meals.domain import MEAL_TYPES
from app.modules.meals.schemas import FoodResponse, MealCreate, MealResponse

_TAG_ERRORS = {"union_tag_invalid", "union_tag_not_found"}


def strip_union_tag(errors: Any) -> list[dict[str, Any]]:
    """422 paths without the union tag (AD-10): ``items[0].amount``, not ``solids.items[0].amount``.

    Pydantic puts the chosen variant's tag right after ``body``; a missing or unknown tag is
    reported at the body root and is moved to ``meal_type``.
    """
    out: list[dict[str, Any]] = []
    for err in errors:
        loc = tuple(err.get("loc", ()))
        if err.get("type") in _TAG_ERRORS:
            loc = ("body", "meal_type")
        elif len(loc) > 1 and loc[0] == "body" and loc[1] in MEAL_TYPES:
            loc = ("body", *loc[2:])
        out.append({**err, "loc": loc})
    return out


class MealRoute(APIRoute):
    """Rewrites validation errors with ``strip_union_tag``; the global handler formats them."""

    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        handler = super().get_route_handler()

        async def route_handler(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError as exc:
                raise RequestValidationError(
                    strip_union_tag(exc.errors()), body=exc.body, endpoint_ctx=exc.endpoint_ctx
                ) from None

        return route_handler


# No meal list or read route here: the overview endpoint reads meals; the Food Catalog is
# ``foods_router`` below. No PATCH: a wrong meal is deleted and logged again.
router = APIRouter(prefix="/api/children/{child_id}/meals", tags=["meals"], route_class=MealRoute)


@router.post(
    "",
    response_model=MealResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_same_origin)],
    responses={status.HTTP_200_OK: {"model": MealResponse, "description": "Retry of a stored meal (AD-26)"}},
)
async def create_meal(
    body: MealCreate,
    response: Response,
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> MealResponse:
    meal, created = await service.create_meal(session, child.user_id, child.id, body)
    await session.commit()
    if not created:
        response.status_code = status.HTTP_200_OK
    return MealResponse.model_validate(meal)


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_same_origin)])
async def delete_meal(
    id: uuid.UUID,  # noqa: A002  (the documented path segment is {id})
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await service.delete_meal(session, child.id, id)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# The Food Catalog of one child (Story 3.3). A GET, so no same-origin check.
foods_router = APIRouter(prefix="/api/children/{child_id}/foods", tags=["meals"])


@foods_router.get("", response_model=list[FoodResponse])
async def list_foods(
    child: Child = Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
) -> list[FoodResponse]:
    foods = await service.list_foods(session, child.user_id, child.id)
    return [FoodResponse.model_validate(food) for food in foods]
