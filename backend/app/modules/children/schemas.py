import re
import unicodedata
import uuid
from datetime import UTC, date, datetime, timedelta

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.children.models import COMMENT_MAX, NAME_MAX, NICKNAME_MAX

# The backend never knows the device's calendar day (AD-7). A birth date is "in the future"
# only once it is later than today in the earliest time zone on earth (UTC+14), so a parent
# just after local midnight is never refused; the form checks the device day exactly.
_EARLIEST_ZONE = timedelta(hours=14)
_ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
# The form reads years before 1900 as a typo; the server keeps the same floor.
EARLIEST_BIRTH_DATE = date(1900, 1, 1)


def latest_today(now: datetime | None = None) -> date:
    return ((now or datetime.now(UTC)) + _EARLIEST_ZONE).date()


def clean_text(value: str) -> str:
    """NFC and trimmed. NUL and lone surrogates are refused: Postgres text cannot hold them."""
    if "\x00" in value:
        raise ValueError("Text must not contain NUL characters")
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise ValueError("Text must be valid Unicode") from None
    return unicodedata.normalize("NFC", value).strip()


def _optional(value: str | None, limit: int) -> str | None:
    if value is None:
        return None
    cleaned = clean_text(value)
    if len(cleaned) > limit:
        raise ValueError(f"At most {limit} characters")
    return cleaned or None


class ChildCreate(BaseModel):
    name: str = Field(description="Shown only in the app; never sent to the AI provider.")
    birth_date: date
    nickname: str | None = None
    comment: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("Name is required")
        if len(cleaned) > NAME_MAX:
            raise ValueError(f"At most {NAME_MAX} characters")
        return cleaned

    @field_validator("birth_date", mode="before")
    @classmethod
    def _iso_date_only(cls, value: object) -> object:
        # Only "YYYY-MM-DD": no timestamps, numbers or datetimes that Pydantic would coerce.
        if isinstance(value, date) and not isinstance(value, datetime):
            return value
        if isinstance(value, str) and _ISO_DATE.fullmatch(value):
            return value
        raise ValueError("Use an ISO date (YYYY-MM-DD)")

    @field_validator("birth_date")
    @classmethod
    def _not_in_future(cls, value: date) -> date:
        if value > latest_today():
            raise ValueError("Birth date is in the future")
        if value < EARLIEST_BIRTH_DATE:
            raise ValueError("Birth date is before 1900")
        return value

    @field_validator("nickname")
    @classmethod
    def _nickname(cls, value: str | None) -> str | None:
        return _optional(value, NICKNAME_MAX)

    @field_validator("comment")
    @classmethod
    def _comment(cls, value: str | None) -> str | None:
        return _optional(value, COMMENT_MAX)


class ChildResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    birth_date: date
    nickname: str | None
    comment: str | None
    created_at: datetime
