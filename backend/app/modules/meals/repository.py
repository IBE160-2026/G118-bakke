"""Meal and food queries. Every lookup that serves a route is scoped to ``child_id`` or ``user_id`` (AD-5).

Meals are read in one statement (one snapshot, AD-25): the child's latest start, the meals asked
for, their items, foods and each food's first item for the child. The rows are grouped into the
plain ``Meal``/``MealItemView`` dataclasses that ``MealResponse`` validates from.
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, and_, delete, desc, func, insert, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.children.models import Child
from app.modules.meals import domain
from app.modules.meals.models import Food, MealEntry, MealItem

_entries = MealEntry.__table__
_items = MealItem.__table__
_foods = Food.__table__


@dataclass
class MealItemView:
    id: uuid.UUID
    food_id: uuid.UUID
    name: str
    amount: float | None
    unit: str | None
    first_for_child: bool


@dataclass
class CatalogFood:
    id: uuid.UUID
    name: str
    first_logged_at: datetime
    times_logged: int


@dataclass
class Meal:
    id: uuid.UUID
    meal_type: str
    started_at: datetime
    ended_at: datetime | None
    side: str | None
    amount_ml: int | None
    bottle_subtype: str | None
    items: list[MealItemView] = field(default_factory=list)

    @property
    def duration_minutes(self) -> int | None:
        return domain.duration_minutes(self.started_at, self.ended_at)


async def lock_child(session: AsyncSession, child_id: uuid.UUID) -> bool:
    """``SELECT … FOR NO KEY UPDATE`` on the child row; serializes every meal write of one child.

    NO KEY UPDATE so FK inserts into child-owned tables (FOR KEY SHARE) are not blocked.
    False when the child no longer exists.
    """
    stmt = select(Child.id).where(Child.id == child_id).with_for_update(key_share=True)
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def child_id_of(session: AsyncSession, meal_id: uuid.UUID) -> uuid.UUID | None:
    """The owning child of a meal id, across children: only for the AD-26 client-id check."""
    stmt = select(_entries.c.child_id).where(_entries.c.id == meal_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def food_keys(session: AsyncSession, user_id: uuid.UUID) -> list[str]:
    """Every normalized food name of one user (a user has few foods)."""
    stmt = select(_foods.c.normalized_name).where(_foods.c.user_id == user_id)
    return list((await session.execute(stmt)).scalars())


async def upsert_foods(session: AsyncSession, user_id: uuid.UUID, names: dict[str, str]) -> dict[str, uuid.UUID]:
    """Insert missing foods and return ``{normalized_name: id}`` for every key in ``names``.

    One multi-row ``INSERT … ON CONFLICT DO UPDATE SET name = foods.name`` (a no-op update, so
    RETURNING also yields existing rows and the first spelling is kept). Keys are distinct and
    sorted, so two concurrent upserts take their row locks in the same order.
    """
    if not names:
        return {}
    rows = [
        {"id": uuid.uuid4(), "user_id": user_id, "name": names[key], "normalized_name": key} for key in sorted(names)
    ]
    stmt = pg_insert(_foods).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=[_foods.c.user_id, _foods.c.normalized_name], set_={"name": _foods.c.name}
    ).returning(_foods.c.id, _foods.c.normalized_name)
    return {key: food_id for food_id, key in (await session.execute(stmt)).all()}


async def insert_meal(session: AsyncSession, values: dict[str, Any], items: list[dict[str, Any]]) -> None:
    await session.execute(insert(_entries).values(values))
    if items:
        await session.execute(insert(_items).values(items))


async def delete_for_child(session: AsyncSession, child_id: uuid.UUID, meal_id: uuid.UUID) -> None:
    """Items go by FK cascade; foods stay."""
    await session.execute(delete(_entries).where(_entries.c.id == meal_id, _entries.c.child_id == child_id))


async def delete_foods_for_user(session: AsyncSession, user_id: uuid.UUID) -> None:
    """Delete a user's whole catalog. Call after the user's children (and so their items) are gone."""
    await session.execute(delete(_foods).where(_foods.c.user_id == user_id))


async def _read(
    session: AsyncSession, child_id: uuid.UUID, entry_filter: ColumnElement[bool]
) -> tuple[datetime | None, list[Meal]]:
    """One statement: ``max(started_at)`` of the child, LEFT JOIN the filtered meals and their items.

    Always at least one row (the one-row ``max`` subquery). ``first_for_child`` compares each item
    with its food's first item for the child, by ``(started_at, meal id, item id)``.
    """
    latest = (
        select(func.max(_entries.c.started_at).label("last_started_at"))
        .where(_entries.c.child_id == child_id)
        .subquery("latest")
    )
    first_entry = _entries.alias("first_entry")
    first_item = _items.alias("first_item")
    firsts = (
        select(first_item.c.food_id, first_item.c.id.label("item_id"))
        .ext(distinct_on(first_item.c.food_id))
        .join_from(first_item, first_entry, first_item.c.meal_entry_id == first_entry.c.id)
        .where(first_entry.c.child_id == child_id)
        .order_by(first_item.c.food_id, first_entry.c.started_at, first_entry.c.id, first_item.c.id)
        .subquery("firsts")
    )
    stmt = (
        select(
            latest.c.last_started_at,
            _entries.c.id,
            _entries.c.meal_type,
            _entries.c.started_at,
            _entries.c.ended_at,
            _entries.c.side,
            _entries.c.amount_ml,
            _entries.c.bottle_subtype,
            _items.c.id.label("item_id"),
            _items.c.food_id,
            _foods.c.name.label("food_name"),
            _items.c.amount,
            _items.c.unit,
            (firsts.c.item_id == _items.c.id).label("first_for_child"),
        )
        .select_from(
            latest.outerjoin(_entries, and_(_entries.c.child_id == child_id, entry_filter))
            .outerjoin(_items, _items.c.meal_entry_id == _entries.c.id)
            .outerjoin(_foods, _foods.c.id == _items.c.food_id)
            .outerjoin(firsts, firsts.c.food_id == _items.c.food_id)
        )
        .order_by(_entries.c.started_at, _entries.c.id, _items.c.id)
    )
    rows = (await session.execute(stmt)).all()
    last_started_at = rows[0].last_started_at if rows else None
    meals: list[Meal] = []
    for row in rows:
        if row.id is None:
            continue
        if not meals or meals[-1].id != row.id:
            meals.append(
                Meal(
                    id=row.id,
                    meal_type=row.meal_type,
                    started_at=row.started_at,
                    ended_at=row.ended_at,
                    side=row.side,
                    amount_ml=row.amount_ml,
                    bottle_subtype=row.bottle_subtype,
                )
            )
        if row.item_id is not None:
            meals[-1].items.append(
                MealItemView(
                    id=row.item_id,
                    food_id=row.food_id,
                    name=row.food_name,
                    amount=row.amount,
                    unit=row.unit,
                    first_for_child=bool(row.first_for_child),
                )
            )
    return last_started_at, meals


async def overview_rows(
    session: AsyncSession, child_id: uuid.UUID, window_from: datetime, window_to: datetime
) -> tuple[datetime | None, list[Meal]]:
    """``(latest start of any meal, meals with window_from <= started_at < window_to)`` in one statement.

    Meals are ordered by ``(started_at, id)``, items by id (the order they were sent in).
    """
    in_window = and_(_entries.c.started_at >= window_from, _entries.c.started_at < window_to)
    return await _read(session, child_id, in_window)


async def get_for_child(session: AsyncSession, child_id: uuid.UUID, meal_id: uuid.UUID) -> Meal | None:
    """One meal of one child, read with the overview's query (same shape, same first-item rule)."""
    _, meals = await _read(session, child_id, _entries.c.id == meal_id)
    return meals[0] if meals else None


async def catalog_for_child(session: AsyncSession, user_id: uuid.UUID, child_id: uuid.UUID) -> list[CatalogFood]:
    """The child's Food Catalog, derived at read time in one statement (AD-11, nothing stored).

    Inner joins, so a food without an item for this child is absent (hidden, not deleted).
    ``first_logged_at`` = earliest ``started_at`` of the child's meals holding the food,
    ``times_logged`` = number of the child's items of it. Newest first, then name, then id.
    """
    first_logged_at = func.min(_entries.c.started_at).label("first_logged_at")
    stmt = (
        select(_foods.c.id, _foods.c.name, first_logged_at, func.count(_items.c.id).label("times_logged"))
        .select_from(
            _items.join(_entries, _entries.c.id == _items.c.meal_entry_id).join(_foods, _foods.c.id == _items.c.food_id)
        )
        .where(_entries.c.child_id == child_id, _foods.c.user_id == user_id)
        .group_by(_foods.c.id)
        .order_by(desc(first_logged_at), _foods.c.normalized_name, _foods.c.id)
    )
    return [
        CatalogFood(id=row.id, name=row.name, first_logged_at=row.first_logged_at, times_logged=row.times_logged)
        for row in (await session.execute(stmt)).all()
    ]
