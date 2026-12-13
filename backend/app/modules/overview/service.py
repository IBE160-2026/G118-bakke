"""The overview read (AD-25). The only slice that reads another slice's repository.

Sleeps come only through ``app.modules.sleep.repository`` in one statement, so an open sleep
can never also appear completed in the same answer. Meals come only through
``app.modules.meals.repository`` and diapers only through ``app.modules.diapers.repository``,
each also in one statement. The server never derives a local day:
the client sends the window as instants (``from`` inclusive, ``to`` exclusive).
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, ErrorCode
from app.modules.diapers import repository as diapers_repository
from app.modules.diapers.schemas import DiaperResponse
from app.modules.meals import repository as meals_repository
from app.modules.meals.schemas import MealResponse
from app.modules.overview.schemas import OverviewResponse
from app.modules.sleep import repository as sleep_repository
from app.modules.sleep.schemas import SleepResponse

MAX_WINDOW = timedelta(days=62)


def _invalid(field: str, message: str) -> ApiError:
    return ApiError(422, ErrorCode.validation_error, "Request validation failed", fields={field: message})


def _to_utc(value: datetime, field: str) -> datetime:
    """Out-of-range after UTC conversion is a 422, never a 500."""
    try:
        return value.astimezone(UTC)
    except (OverflowError, ValueError):
        raise _invalid(field, "Date-time is out of range") from None


def check_window(window_from: datetime, window_to: datetime) -> tuple[datetime, datetime]:
    """UTC ``(from, to)``; 422 when ``to <= from`` or the window is longer than 62 days."""
    start = _to_utc(window_from, "from")
    end = _to_utc(window_to, "to")
    if end <= start:
        raise _invalid("to", "Must be after from")
    if end - start > MAX_WINDOW:
        raise _invalid("to", "Window must be at most 62 days")
    return start, end


async def get_overview(
    session: AsyncSession, child_id: uuid.UUID, window_from: datetime, window_to: datetime
) -> OverviewResponse:
    start, end = check_window(window_from, window_to)
    rows = await sleep_repository.overview_rows(session, child_id, start, end)

    open_sleep = next((r for r in rows if r.ended_at is None), None)
    completed = [r for r in rows if r.ended_at is not None]
    last_ended = max((r.ended_at for r in completed if r.ended_at is not None), default=None)
    in_window = [r for r in completed if start <= r.started_at < end]  # rows are ordered (started_at, id)
    last_meal, meals = await meals_repository.overview_rows(session, child_id, start, end)
    last_diaper, diapers = await diapers_repository.overview_rows(session, child_id, start, end)

    return OverviewResponse(
        open_sleep=None if open_sleep is None else SleepResponse.model_validate(open_sleep),
        last_sleep_ended_at=None if last_ended is None else last_ended.astimezone(UTC),
        last_meal_started_at=None if last_meal is None else last_meal.astimezone(UTC),
        last_diaper_changed_at=None if last_diaper is None else last_diaper.astimezone(UTC),
        sleeps=[SleepResponse.model_validate(r) for r in in_window],
        meals=[MealResponse.model_validate(m) for m in meals],
        diapers=[DiaperResponse.model_validate(d) for d in diapers],
    )
