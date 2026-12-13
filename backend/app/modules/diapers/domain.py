"""Diaper rules (Epic 7, FR-19). Pure: no FastAPI, SQLAlchemy or other-slice imports.

A Diaper Entry is one instant (``changed_at``) with a Diaper Kind. Colour and consistency
describe a dirty diaper, so they are only allowed for ``dirty`` and ``both``. A diaper has no
duration and never takes part in the sleep overlap rule.
"""

import unicodedata
from typing import Literal, get_args

DiaperKind = Literal["wet", "dirty", "both"]
DiaperColour = Literal["yellow", "brown", "green", "black", "other"]
DiaperConsistency = Literal["runny", "soft", "firm"]

KINDS: tuple[str, ...] = get_args(DiaperKind)
COLOURS: tuple[str, ...] = get_args(DiaperColour)
CONSISTENCIES: tuple[str, ...] = get_args(DiaperConsistency)

COMMENT_MAX = 500


def allows_details(kind: str) -> bool:
    """True when colour and consistency may be set: only a dirty (or both) diaper has them."""
    return kind != "wet"


def clean_comment(value: str | None) -> str | None:
    """NFC and trimmed; an empty comment is None. 500 characters at most after trimming.

    NUL and lone surrogates are refused: Postgres text cannot hold them.
    """
    if value is None:
        return None
    if "\x00" in value:
        raise ValueError("Text must not contain NUL characters")
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise ValueError("Text must be valid Unicode") from None
    cleaned = unicodedata.normalize("NFC", value).strip()
    if len(cleaned) > COMMENT_MAX:
        raise ValueError(f"At most {COMMENT_MAX} characters")
    return cleaned or None
