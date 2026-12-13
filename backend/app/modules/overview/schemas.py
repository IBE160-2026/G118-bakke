from datetime import datetime

from pydantic import BaseModel, Field

from app.modules.diapers.schemas import DiaperResponse
from app.modules.meals.schemas import MealResponse
from app.modules.sleep.schemas import SleepResponse


class OverviewResponse(BaseModel):
    """One shared read of the day and week (AD-25). Instants are UTC with ``Z``."""

    open_sleep: SleepResponse | None = Field(description="The running sleep, regardless of the window.")
    last_sleep_ended_at: datetime | None = Field(
        description="Latest end of any completed sleep, regardless of the window."
    )
    last_meal_started_at: datetime | None = Field(
        description="Latest start of any meal, regardless of the window."
    )
    last_diaper_changed_at: datetime | None = Field(
        description="Latest changed_at of any diaper, regardless of the window."
    )
    sleeps: list[SleepResponse] = Field(
        description="Completed sleeps with from <= started_at < to, ordered by (started_at, id)."
    )
    meals: list[MealResponse] = Field(
        description="Meals with from <= started_at < to, ordered by (started_at, id); items in the order sent."
    )
    diapers: list[DiaperResponse] = Field(
        description="Diapers with from <= changed_at < to, ordered by (changed_at, id)."
    )
