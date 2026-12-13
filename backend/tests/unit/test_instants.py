"""The one ISO-only guard for request instants (AD-7): no Unix numbers, as text or not."""

from datetime import UTC, datetime

import pytest
from pydantic import TypeAdapter, ValidationError

from app.core.instants import Instant, iso_text_only

ADAPTER = TypeAdapter(Instant)


@pytest.mark.parametrize("value", ["1765062000", "+1765062000", " 1765062000.5 ", ".5", "-5", "5.", 1765062000, 0.5, True])
def test_numbers_are_refused(value: object):
    with pytest.raises(ValidationError):
        ADAPTER.validate_python(value)


def test_iso_text_and_datetimes_pass():
    assert ADAPTER.validate_python("2026-12-12T09:30:00Z") == datetime(2026, 12, 12, 9, 30, tzinfo=UTC)
    aware = datetime(2026, 12, 12, 9, 30, tzinfo=UTC)
    assert ADAPTER.validate_python(aware) == aware


def test_none_passes_to_the_field_type():
    assert iso_text_only(None) is None
