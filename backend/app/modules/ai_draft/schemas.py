"""The fixed AI Draft schema (AD-10, AD-13).

Providers fill `MealDraft`; the guard returns `GuardedDraft`. Neither has a
free-text field: the only strings are `time` (pattern-checked) and a food
`name`, which the guard keeps only when it is a span of the parent's sentence.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MealType = Literal["breastfeeding", "bottle", "solids"]
Side = Literal["left", "right", "both"]
BottleSubtype = Literal["expressed_breast_milk", "formula"]
Unit = Literal["ml", "g", "dl", "ss", "ts", "stk"]
DraftStatus = Literal["ok", "empty", "declined", "fallback"]

HHMM_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


class DraftItem(BaseModel):
    """One solids item, sent by name like `SolidsCreate.items[]`."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    amount: float | None = Field(default=None, gt=0, le=10_000)
    unit: Unit | None = None


class MealDraft(BaseModel):
    """The meal create contract's fields, all optional, with `time` for `started_at`.

    `time` is a local "HH:MM" start time. There is no `ended_at`: a stated end
    time is not a start, so the guard leaves `time` blank instead.
    """

    model_config = ConfigDict(extra="forbid")

    meal_type: MealType | None = None
    time: str | None = Field(default=None, pattern=HHMM_PATTERN)
    duration_minutes: int | None = Field(default=None, gt=0, le=600)
    side: Side | None = None
    amount_ml: int | None = Field(default=None, gt=0, le=2_000)
    bottle_subtype: BottleSubtype | None = None
    items: list[DraftItem] = Field(default_factory=list, max_length=20)


class GuardedDraft(BaseModel):
    """What the parent is shown: the guarded draft, its blank fields and a status.

    `missing` holds flattened field paths (`time`, `items[1].amount`), the same
    form as the meal create endpoint's 422 paths.
    """

    model_config = ConfigDict(extra="forbid")

    status: DraftStatus
    draft: MealDraft = Field(default_factory=MealDraft)
    missing: list[str] = Field(default_factory=list)
    question_ignored: bool = False

    @classmethod
    def fallback(cls) -> "GuardedDraft":
        """Provider failure or timeout: an empty draft the parent fills by hand (AD-14)."""
        return cls(status="fallback")
