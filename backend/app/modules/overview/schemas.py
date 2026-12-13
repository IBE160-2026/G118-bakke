from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.modules.sleep.schemas import SleepResponse


class OverviewResponse(BaseModel):
    """One shared read of the day and week (AD-25). Instants are UTC with ``Z``."""

    open_sleep: SleepResponse | None = Field(description="The running sleep, regardless of the window.")
    last_sleep_ended_at: datetime | None = Field(
        description="Latest end of any completed sleep, regardless of the window."
    )
    last_meal_started_at: datetime | None = Field(description="Always null until meals exist (Epic 3).")
    sleeps: list[SleepResponse] = Field(
        description="Completed sleeps with from <= started_at < to, ordered by (started_at, id)."
    )
    # Typed as unknown items so Epic 3 can narrow it without breaking callers.
    meals: list[Any] = Field(description="Always empty until meals exist (Epic 3).")
