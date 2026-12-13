"""The committed frontend schema.d.ts must list the same error codes as the backend (AD-4, AD-16)."""

import re
from pathlib import Path

from app.core.errors import ErrorCode

SCHEMA = Path(__file__).resolve().parents[3] / "frontend" / "src" / "lib" / "api" / "schema.d.ts"


def test_generated_error_codes_match_backend():
    match = re.search(r"ErrorCode: ([^;]+);", SCHEMA.read_text(encoding="utf-8"))
    assert match, "ErrorCode missing from schema.d.ts; run `npm run gen:api`"
    assert set(re.findall(r'"([a-z_]+)"', match.group(1))) == {c.value for c in ErrorCode}, (
        "schema.d.ts is stale; run `npm run gen:api`"
    )
