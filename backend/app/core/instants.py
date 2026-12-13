"""ISO-8601 instants in requests (AD-7). Standard library and Pydantic only.

Pydantic reads a number, or a string holding only a number ("1765062000", ".5", "-5"), as a
Unix time. The API takes ISO-8601 text with an offset only, so every instant in a request
body or query goes through ``iso_text_only`` first.
"""

import re
from datetime import datetime
from typing import Annotated

from pydantic import AwareDatetime, BeforeValidator

_NUMBER = re.compile(r"^\s*[-+]?(\d+(\.\d*)?|\.\d+)\s*$")


def iso_text_only(value: object) -> object:
    """Pass ISO text, a datetime or None on to the field type; refuse numbers and number-only text.

    None passes through so the field type decides (nullable on create, refused on PATCH).
    """
    if value is None or isinstance(value, datetime):
        return value
    if isinstance(value, str) and not _NUMBER.match(value):
        return value
    raise ValueError("Use an ISO-8601 date-time with an offset")


Instant = Annotated[AwareDatetime, BeforeValidator(iso_text_only)]
"""An aware datetime given as ISO-8601 text (or a datetime), never as a Unix number."""
