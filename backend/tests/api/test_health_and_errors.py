"""Health, docs and the AD-16 error envelope (I/O matrix rows)."""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi import Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.core.errors import ApiError, ErrorCode, ErrorDetails, SleepConflict
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError


CONFLICT_ID = uuid.UUID("0b9b8c1e-4a3f-4c2e-9d6a-1f2e3d4c5b6a")


class _Item(BaseModel):
    name: str
    amount: float


class _Body(BaseModel):
    items: list[_Item]


@pytest.fixture
def app(app):
    """Mount throwaway routes that exercise the error handlers."""

    @app.post("/api/_test/body")
    async def _body(body: _Body) -> dict:
        return {"ok": True}

    @app.get("/api/_test/boom")
    async def _boom() -> dict:
        raise RuntimeError("secret internals")

    @app.get("/api/_test/unique")
    async def _unique(session: AsyncSession = Depends(get_session)) -> dict:
        await session.execute(text("CREATE TEMP TABLE t_unique (v int UNIQUE)"))
        await session.execute(text("INSERT INTO t_unique VALUES (1)"))
        await session.execute(text("INSERT INTO t_unique VALUES (1)"))
        return {"ok": True}

    @app.get("/api/_test/api-error")
    async def _api_error() -> dict:
        conflict = SleepConflict(id=CONFLICT_ID, started_at=datetime(2026, 12, 12, 9, 30, tzinfo=UTC), ended_at=None)
        raise ApiError(409, ErrorCode.sleep_overlap, "overlap", details=ErrorDetails(conflict=conflict))

    @app.get("/api/_test/empty-details")
    async def _empty_details() -> dict:
        raise ApiError(409, ErrorCode.sleep_overlap, "overlap", details=ErrorDetails())

    @app.get("/api/_test/forbidden")
    async def _forbidden() -> dict:
        raise HTTPException(status_code=403)

    @app.get("/api/_test/integrity/{state}")
    async def _integrity(state: str) -> dict:
        orig = type("Orig", (Exception,), {"sqlstate": state})()
        raise IntegrityError("INSERT ...", {"secret": "Emma"}, orig)

    return app


async def test_health_reports_mock_mode(app, client):
    # Independent of any developer .env with a real key.
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, openrouter_api_key=None)
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "ai_mode": "mock", "model": None}


async def test_health_reports_openrouter_when_key_set(app, client):
    app.dependency_overrides[get_settings] = lambda: Settings(openrouter_api_key="sk-test", openrouter_model="m/x")
    res = await client.get("/api/health")
    assert res.json() == {"status": "ok", "ai_mode": "openrouter", "model": "m/x"}


async def test_docs_and_openapi_are_under_api(client):
    assert (await client.get("/api/docs")).status_code == 200
    spec = (await client.get("/api/openapi.json")).json()
    assert {"ErrorEnvelope", "ErrorCode", "HealthResponse"} <= set(spec["components"]["schemas"])
    assert set(spec["components"]["schemas"]["ErrorCode"]["enum"]) == {c.value for c in ErrorCode}


async def test_unknown_route_returns_not_found_envelope(client):
    res = await client.get("/api/nope")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "not_found"
    assert set(res.json()) == {"error"}


async def test_wrong_method_returns_not_found_envelope(client):
    res = await client.delete("/api/health")
    assert res.status_code == 405
    assert res.json()["error"]["code"] == "not_found"


async def test_invalid_body_returns_flattened_fields(client):
    res = await client.post("/api/_test/body", json={"items": [{"name": "banan", "amount": "lots"}]})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error"
    assert list(err["fields"]) == ["items[0].amount"]


async def test_unhandled_exception_returns_internal_error_without_internals(client):
    res = await client.get("/api/_test/boom")
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "internal_error"
    assert "secret" not in res.text


async def test_unique_violation_returns_conflict(client):
    res = await client.get("/api/_test/unique")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "conflict"


async def test_api_error_passes_code_and_details(client):
    res = await client.get("/api/_test/api-error")
    assert res.status_code == 409
    # An open conflict keeps its explicit null; unset extras and fields stay out.
    assert res.json() == {
        "error": {
            "code": "sleep_overlap",
            "message": "overlap",
            "details": {"conflict": {"id": str(CONFLICT_ID), "started_at": "2026-12-12T09:30:00Z", "ended_at": None}},
        }
    }


async def test_empty_details_are_left_out(client):
    res = await client.get("/api/_test/empty-details")
    assert res.json() == {"error": {"code": "sleep_overlap", "message": "overlap"}}


async def test_error_details_are_typed_in_openapi(client):
    """The generated client gets a type for details.conflict (AD-4, AD-8)."""
    schemas = (await client.get("/api/openapi.json")).json()["components"]["schemas"]
    details = schemas["ErrorBody"]["properties"]["details"]
    assert {"$ref": "#/components/schemas/ErrorDetails"} in details["anyOf"]
    conflict = schemas["SleepConflict"]
    assert set(conflict["required"]) == {"id", "started_at", "ended_at"}
    assert {"type": "null"} in conflict["properties"]["ended_at"]["anyOf"]


async def test_forbidden_maps_to_unauthorized(client):
    res = await client.get("/api/_test/forbidden")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(
    ("state", "status", "code"),
    [("23P01", 409, "sleep_overlap"), ("23505", 409, "conflict"), ("23503", 409, "conflict"), ("23502", 500, "internal_error")],
)
async def test_integrity_errors_map_by_sqlstate(client, state, status, code):
    res = await client.get(f"/api/_test/integrity/{state}")
    assert res.status_code == status
    assert res.json()["error"]["code"] == code
    assert "Emma" not in res.text


async def test_malformed_json_reports_body_field(client):
    res = await client.post(
        "/api/_test/body", content=b'{"items": [', headers={"content-type": "application/json"}
    )
    assert res.status_code == 422
    assert list(res.json()["error"]["fields"]) == ["body"]
