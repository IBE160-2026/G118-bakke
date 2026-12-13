"""The one meal create contract and the meal read model (AD-10, AD-25, AD-26).

Field names and limits match ``ai_draft.schemas.MealDraft``. The one difference is the time:
the draft's local "HH:MM" ``time`` is turned into ``started_at`` (ISO-8601 with an offset) by
the client before it posts here. Unknown fields are ignored.
Rules that need more than one field (exactly one of ``ended_at``/``duration_minutes``, end
after start, a unit needs an amount, nothing in the future) live in the service.
"""

import re
import unicodedata
import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.modules.meals.domain import (
    AMOUNT_MAX,
    AMOUNT_ML_MAX,
    DURATION_MAX,
    ITEMS_MAX,
    NAME_MAX,
    BottleSubtype,
    MealType,
    Side,
    Unit,
)


_NUMBER = re.compile(r"^\s*[-+]?(\d+(\.\d*)?|\.\d+)\s*$")


def _iso_text_only(value: object) -> object:
    """Only ISO-8601 text (or a datetime): no Unix numbers, bare or as a numeric string,
    that Pydantic would coerce."""
    if value is None or isinstance(value, datetime) or (isinstance(value, str) and not _NUMBER.match(value)):
        return value
    raise ValueError("Use an ISO-8601 date-time with an offset")


def _to_utc(value: datetime | None) -> datetime | None:
    """Store and compare in UTC (AD-7). Out-of-range after conversion is a 422, not a 500."""
    if value is None:
        return None
    try:
        return value.astimezone(UTC)
    except (OverflowError, ValueError):
        raise ValueError("Date-time is out of range") from None


def _trim_name(value: object) -> object:
    """NFC, trim and collapse whitespace before the length check (it sees the stored form,
    ``domain.display_name``); refuse control characters."""
    if not isinstance(value, str):
        return value
    if any(ch < " " and ch not in "\t\n\r" or ch == "\x7f" for ch in value):
        raise ValueError("Must not contain control characters")
    return " ".join(unicodedata.normalize("NFC", value).split())


class _MealCreateBase(BaseModel):
    # Unknown fields are ignored, as in SleepCreate.
    id: uuid.UUID | None = Field(
        default=None, description="Client-generated id for an idempotent retry (AD-26). Reuse only for an unchanged retry."
    )
    started_at: AwareDatetime = Field(description="When the meal started: ISO-8601 date-time with an offset.")

    _iso_only = field_validator("started_at", mode="before")(_iso_text_only)
    _utc = field_validator("started_at")(_to_utc)


class BreastfeedingCreate(_MealCreateBase):
    meal_type: Literal["breastfeeding"]
    ended_at: AwareDatetime | None = Field(default=None, description="Send exactly one of ended_at and duration_minutes.")
    duration_minutes: int | None = Field(
        default=None, ge=1, le=DURATION_MAX, description="Send exactly one of ended_at and duration_minutes."
    )
    side: Side | None = None

    _iso_only_end = field_validator("ended_at", mode="before")(_iso_text_only)
    _utc_end = field_validator("ended_at")(_to_utc)


class BottleCreate(_MealCreateBase):
    meal_type: Literal["bottle"]
    amount_ml: int = Field(ge=1, le=AMOUNT_ML_MAX)
    bottle_subtype: BottleSubtype


class MealItemCreate(BaseModel):
    """One food by name, never by id; an unknown name becomes a new food (AD-11)."""

    name: str = Field(min_length=1, max_length=NAME_MAX, description="1–80 characters after trimming.")
    amount: float | None = Field(default=None, gt=0, le=AMOUNT_MAX, description="Required when unit is set.")
    unit: Unit | None = None

    _trim = field_validator("name", mode="before")(_trim_name)


class SolidsCreate(_MealCreateBase):
    meal_type: Literal["solids"]
    items: list[MealItemCreate] = Field(min_length=1, max_length=ITEMS_MAX)


MealCreate = Annotated[BreastfeedingCreate | BottleCreate | SolidsCreate, Field(discriminator="meal_type")]


class MealItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    food_id: uuid.UUID
    name: str = Field(description="The food's display name (its first spelling).")
    amount: float | None
    unit: Unit | None
    first_for_child: bool = Field(description="True for the child's first item of this food, by (started_at, meal id, item id).")


class MealResponse(BaseModel):
    """One meal; type fields of the other types are null, ``items`` is empty unless solids."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meal_type: MealType
    started_at: datetime
    ended_at: datetime | None
    duration_minutes: int | None = Field(description="Whole minutes, floored; breastfeeding only.")
    side: Side | None
    amount_ml: int | None
    bottle_subtype: BottleSubtype | None
    items: list[MealItemResponse] = Field(description="In the order they were sent.")


class FoodResponse(BaseModel):
    """One food of the child's Food Catalog; stats are derived per child at read time (AD-11)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str = Field(description="The food's display name (its first spelling).")
    first_logged_at: datetime = Field(description="Start of the child's earliest meal holding this food.")
    times_logged: int = Field(description="Number of the child's meal items of this food.")
