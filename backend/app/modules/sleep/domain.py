"""Sleep rules (AD-8). Pure: no FastAPI, SQLAlchemy or other-slice imports.

Intervals are half-open ``[started_at, ended_at)``; an open sleep (``ended_at`` None)
runs to +infinity. Touching endpoints do not overlap. ``overlaps()`` is the only
overlap test in the code base.
"""

import uuid
from collections.abc import Iterable
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Protocol, TypeVar


class Quality(StrEnum):
    calm = "calm"
    restless = "restless"
    not_rated = "not_rated"


class Interval(Protocol):
    @property
    def id(self) -> uuid.UUID: ...
    @property
    def started_at(self) -> datetime: ...
    @property
    def ended_at(self) -> datetime | None: ...


T = TypeVar("T", bound=Interval)


def overlaps(a_start: datetime, a_end: datetime | None, b_start: datetime, b_end: datetime | None) -> bool:
    """True when ``[a_start, a_end)`` and ``[b_start, b_end)`` share an instant (None end = +inf)."""
    a_starts_before_b_ends = b_end is None or a_start < b_end
    b_starts_before_a_ends = a_end is None or b_start < a_end
    return a_starts_before_b_ends and b_starts_before_a_ends


def find_conflict(
    candidate_id: uuid.UUID | None, started_at: datetime, ended_at: datetime | None, existing: Iterable[T]
) -> T | None:
    """The earliest-starting sleep in ``existing`` that overlaps the candidate, or None.

    ``candidate_id`` is skipped, so a retried or completed sleep never conflicts with itself.
    """
    for other in sorted(existing, key=lambda s: (s.started_at, str(s.id))):
        if candidate_id is not None and other.id == candidate_id:
            continue
        if overlaps(started_at, ended_at, other.started_at, other.ended_at):
            return other
    return None


def duration_minutes(started_at: datetime, ended_at: datetime | None) -> int | None:
    """Whole minutes, floored; None while the sleep is open."""
    if ended_at is None:
        return None
    return (ended_at - started_at) // timedelta(minutes=1)
