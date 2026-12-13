import uuid
from datetime import UTC, datetime

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, computed_field, field_validator

from app.modules.sleep.domain import Quality, duration_minutes


def _iso_text_only(value: object) -> object:
    """Only ISO-8601 text (or a datetime): no Unix numbers that Pydantic would coerce.

    None passes through; the field type decides (nullable on create, refused on PATCH).
    """
    if value is None or isinstance(value, (str, datetime)):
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


class SleepCreate(BaseModel):
    # Unknown fields are ignored, as in ChildCreate.
    id: uuid.UUID | None = Field(
        default=None, description="Client-generated id for an idempotent retry (AD-26). Reuse only for an unchanged retry."
    )
    started_at: AwareDatetime
    ended_at: AwareDatetime | None = Field(default=None, description="Set only for a sleep logged after the fact.")
    # Optional (AD-9). The default is left out of the OpenAPI schema: openapi-typescript would
    # otherwise mark a field with a default as required in the generated client type.
    quality: Quality = Field(
        default=Quality.not_rated,
        description="Defaults to not_rated.",
        json_schema_extra=lambda schema: schema.pop("default", None),
    )

    _iso_only = field_validator("started_at", "ended_at", mode="before")(_iso_text_only)
    _utc = field_validator("started_at", "ended_at")(_to_utc)


class SleepUpdate(BaseModel):
    """Only ``ended_at`` (while open) and ``quality`` (AD-9). Applied with ``exclude_unset``;
    an explicit null is a 422."""

    model_config = ConfigDict(extra="forbid")

    ended_at: AwareDatetime = None  # type: ignore[assignment]
    quality: Quality = None  # type: ignore[assignment]

    _iso_only = field_validator("ended_at", mode="before")(_iso_text_only)
    _utc = field_validator("ended_at")(_to_utc)


class SleepResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None
    quality: Quality

    @computed_field  # type: ignore[prop-decorator]
    @property
    def duration_minutes(self) -> int | None:
        """Whole minutes, floored; null while the sleep is open."""
        return duration_minutes(self.started_at, self.ended_at)
