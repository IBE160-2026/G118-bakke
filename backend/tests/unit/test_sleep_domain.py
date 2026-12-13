"""Sleep overlap rules (AD-8), driven by tests/fixtures/sleep_overlap_cases.json."""

import ast
import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.modules.sleep import domain
from app.modules.sleep.domain import Quality, duration_minutes, find_conflict, overlaps

CASES = json.loads((Path(__file__).resolve().parents[1] / "fixtures" / "sleep_overlap_cases.json").read_text("utf-8"))


@dataclass
class Sleep:
    id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None


def _dt(value: str | None) -> datetime | None:
    return None if value is None else datetime.fromisoformat(value)


def _sleep(raw: dict) -> Sleep:
    return Sleep(uuid.UUID(raw["id"]), _dt(raw["started_at"]), _dt(raw["ended_at"]))


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_fixture_case(case):
    candidate = case["candidate"]
    candidate_id = uuid.UUID(candidate["id"]) if candidate.get("id") else None
    existing = [_sleep(s) for s in case["existing"]]
    conflict = find_conflict(candidate_id, _dt(candidate["started_at"]), _dt(candidate["ended_at"]), existing)
    expected = case["expected_conflict"]
    assert (str(conflict.id) if conflict else None) == expected


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_overlaps_is_symmetric(case):
    a_start, a_end = _dt(case["candidate"]["started_at"]), _dt(case["candidate"]["ended_at"])
    for other in map(_sleep, case["existing"]):
        assert overlaps(a_start, a_end, other.started_at, other.ended_at) == overlaps(
            other.started_at, other.ended_at, a_start, a_end
        )


def test_fixture_covers_the_required_kinds():
    names = " ".join(c["name"] for c in CASES)
    for kind in ("cross-midnight", "touching", "contained", "containing", "open", "two open", "retry"):
        assert kind in names, kind
    assert any(c["expected_conflict"] is None for c in CASES)
    assert any(c["expected_conflict"] is not None for c in CASES)


T0 = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    ("a", "b", "expected"),
    [
        ((0, 60), (60, 120), False),
        ((0, 60), (59, 120), True),
        ((0, None), (0, None), True),
        ((0, None), (-60, 0), False),
        ((0, None), (-60, 1), True),
        ((0, 60), (10, 20), True),
    ],
)
def test_overlaps_table(a, b, expected):
    def interval(pair):
        start, end = pair
        return T0 + timedelta(minutes=start), None if end is None else T0 + timedelta(minutes=end)

    assert overlaps(*interval(a), *interval(b)) is expected
    assert overlaps(*interval(b), *interval(a)) is expected


@pytest.mark.parametrize(
    ("delta", "minutes"),
    [
        (timedelta(seconds=59), 0),
        (timedelta(seconds=60), 1),
        (timedelta(minutes=44, seconds=59, microseconds=999_999), 44),
        (timedelta(hours=4, minutes=35), 275),
        (timedelta(hours=4, minutes=35, seconds=59), 275),
    ],
)
def test_duration_is_floored_to_whole_minutes(delta, minutes):
    assert duration_minutes(T0, T0 + delta) == minutes


def test_duration_is_none_while_open():
    assert duration_minutes(T0, None) is None


def test_quality_values():
    assert [q.value for q in Quality] == ["calm", "restless", "not_rated"]


def test_domain_imports_no_framework_or_other_slice():
    tree = ast.parse(Path(domain.__file__).read_text("utf-8"))
    modules: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules += [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            modules.append(node.module or "")
    for name in modules:
        root = name.split(".")[0]
        assert root not in {"fastapi", "sqlalchemy", "starlette", "pydantic", "app"}, name
