"""The diaper create contract and read model (Epic 7, AD-25, AD-26).

Unknown fields are ignored, as in ``SleepCreate``. The rules that need more than one field
(colour and consistency only for ``dirty``/``both``) and the future check live in the service.
"""

import uuid
from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.core.instants import iso_text_only
from app.modules.diapers.domain import COMMENT_MAX, DiaperColour, DiaperConsistency, DiaperKind, clean_comment


def _to_utc(value: datetime) -> datetime:
    """Store and compare in UTC (AD-7). Out-of-range after conversion is a 422, not a 500."""
    try:
        return value.astimezone(UTC)
    except (OverflowError, ValueError):
        raise ValueError("Date-time is out of range") from None


Comment = Annotated[
    str | None,
    AfterValidator(clean_comment),
    Field(description=f"Trimmed; an empty comment is stored as null. At most {COMMENT_MAX} characters."),
]


class DiaperCreate(BaseModel):
    id: uuid.UUID | None = Field(
        default=None, description="Client-generated id for an idempotent retry (AD-26). Reuse only for an unchanged retry."
    )
    changed_at: AwareDatetime = Field(description="When the diaper was changed: ISO-8601 date-time with an offset.")
    kind: DiaperKind
    colour: DiaperColour | None = Field(default=None, description="Only for dirty or both.")
    consistency: DiaperConsistency | None = Field(default=None, description="Only for dirty or both.")
    comment: Comment = None

    _iso_only = field_validator("changed_at", mode="before")(iso_text_only)
    _utc = field_validator("changed_at")(_to_utc)


class DiaperResponse(BaseModel):
    """One diaper change. ``colour`` and ``consistency`` are null for a wet diaper."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    child_id: uuid.UUID
    changed_at: datetime
    kind: DiaperKind
    colour: DiaperColour | None
    consistency: DiaperConsistency | None
    comment: str | None
