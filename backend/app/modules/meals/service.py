"""Meal writes (AD-10, AD-11, AD-26). Nothing here commits; the router (or the seed) does.

Create order, as for sleep: client-id lookup → 422 rules → child lock → client-id re-check →
food resolution and upsert → insert → read back. No food names or amounts are logged.
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, ErrorCode
from app.modules.meals import domain, repository
from app.modules.meals.repository import CatalogFood, Meal
from app.modules.meals.schemas import BottleCreate, BreastfeedingCreate, MealCreate, SolidsCreate

FUTURE_TOLERANCE = timedelta(minutes=5)


def now() -> datetime:
    """The server clock; the one helper tests patch."""
    return datetime.now(UTC)


def _invalid(fields: dict[str, str]) -> ApiError:
    return ApiError(422, ErrorCode.validation_error, "Request validation failed", fields=fields)


def _breastfeeding_end(data: BreastfeedingCreate) -> datetime:
    """The stored end: ``ended_at`` as sent, or ``started_at + duration_minutes``.

    422 unless exactly one is sent, when the end is not after the start, when a sent end gives
    a duration outside 1–600 whole minutes (the limit ``duration_minutes`` has), or when the
    given end or duration reaches later than now + 5 minutes.
    """
    if (data.ended_at is None) == (data.duration_minutes is None):
        raise _invalid({"duration_minutes": "Send exactly one of ended_at and duration_minutes"})
    latest = now() + FUTURE_TOLERANCE
    future = {"started_at": "Is in the future"} if data.started_at > latest else {}
    if data.ended_at is not None:
        if data.ended_at <= data.started_at:
            raise _invalid({"ended_at": "Must be after started_at"})
        minutes = domain.duration_minutes(data.started_at, data.ended_at)
        if minutes is None or not 1 <= minutes <= domain.DURATION_MAX:
            raise _invalid({"ended_at": f"Duration must be 1–{domain.DURATION_MAX} minutes"})
        ended_at = data.ended_at
        given = "ended_at"
    else:
        assert data.duration_minutes is not None
        given = "duration_minutes"
        try:
            ended_at = data.started_at + timedelta(minutes=data.duration_minutes)
        except OverflowError:
            raise ApiError(422, ErrorCode.in_future, "Time is in the future", fields=future | {given: "Is in the future"}) from None
    if ended_at > latest:
        future[given] = "Is in the future"
    if future:
        raise ApiError(422, ErrorCode.in_future, "Time is in the future", fields=future)
    return ended_at


def _check_started_at(started_at: datetime) -> None:
    if started_at > now() + FUTURE_TOLERANCE:
        raise ApiError(422, ErrorCode.in_future, "Time is in the future", fields={"started_at": "Is in the future"})


def _check_items(data: SolidsCreate) -> None:
    missing = {f"items[{i}].amount": "Required when unit is set" for i, item in enumerate(data.items) if item.unit and item.amount is None}
    if missing:
        raise _invalid(missing)


async def _replay(session: AsyncSession, child_id: uuid.UUID, meal_id: uuid.UUID) -> Meal | None:
    """AD-26: a known client id returns the stored meal for its own child, else 409; None if unknown."""
    owner = await repository.child_id_of(session, meal_id)
    if owner is None:
        return None
    if owner != child_id:
        raise ApiError(409, ErrorCode.conflict, "Id is already used")
    return await repository.get_for_child(session, child_id, meal_id)


async def _lock_child(session: AsyncSession, child_id: uuid.UUID) -> None:
    if not await repository.lock_child(session, child_id):
        raise ApiError(404, ErrorCode.not_found, "Child not found")


async def create_meal(
    session: AsyncSession, user_id: uuid.UUID, child_id: uuid.UUID, data: MealCreate
) -> tuple[Meal, bool]:
    """Create a meal for an owned child of ``user_id``. Returns ``(meal, created)``; False for a retry."""
    if data.id is not None and (stored := await _replay(session, child_id, data.id)) is not None:
        return stored, False

    values: dict[str, object] = {"child_id": child_id, "meal_type": data.meal_type, "started_at": data.started_at}
    match data:
        case BreastfeedingCreate():
            values |= {"ended_at": _breastfeeding_end(data), "side": data.side}
        case BottleCreate():
            _check_started_at(data.started_at)
            values |= {"amount_ml": data.amount_ml, "bottle_subtype": data.bottle_subtype}
        case SolidsCreate():
            _check_items(data)
            _check_started_at(data.started_at)

    await _lock_child(session, child_id)
    # A concurrent retry with the same id waited on the lock; it now sees the committed row.
    if data.id is not None and (stored := await _replay(session, child_id, data.id)) is not None:
        return stored, False

    meal_id = data.id or uuid.uuid4()
    items: list[dict[str, object]] = []
    if isinstance(data, SolidsCreate):
        plan = domain.plan_foods([item.name for item in data.items], await repository.food_keys(session, user_id))
        food_ids = await repository.upsert_foods(session, user_id, plan.names)
        items = [
            # uuid7 is time-ordered, so the items keep the order they were sent in.
            {"id": uuid.uuid7(), "meal_entry_id": meal_id, "food_id": food_ids[key], "amount": item.amount, "unit": item.unit}
            for key, item in zip(plan.keys, data.items, strict=True)
        ]
    await repository.insert_meal(session, values | {"id": meal_id}, items)
    meal = await repository.get_for_child(session, child_id, meal_id)
    assert meal is not None
    return meal, True


async def delete_meal(session: AsyncSession, child_id: uuid.UUID, meal_id: uuid.UUID) -> None:
    """Idempotent: a meal that is already gone is not an error. Its items go by cascade; foods stay."""
    await _lock_child(session, child_id)
    await repository.delete_for_child(session, child_id, meal_id)


async def list_foods(session: AsyncSession, user_id: uuid.UUID, child_id: uuid.UUID) -> list[CatalogFood]:
    """The child's Food Catalog, newest first (AD-11). Read only; nothing is stored."""
    return await repository.catalog_for_child(session, user_id, child_id)


async def delete_all_foods_for_user(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Used by the demo seed only, after the demo user's children are deleted (AD-17). Does not commit."""
    await repository.delete_foods_for_user(session, user_id)
