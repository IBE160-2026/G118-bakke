"""The request log holds only method, route template, status, error code and duration."""

import logging

import pytest
from fastapi import HTTPException


@pytest.fixture
def app(app):
    @app.get("/api/_test/items/{item_id}")
    async def _item(item_id: str) -> dict:
        raise HTTPException(status_code=404)

    @app.get("/api/_test/crash")
    async def _crash() -> dict:
        raise RuntimeError("Emma 150 ml")

    return app


def _lines(caplog) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == "barneloggen.request"]


async def test_logs_route_template_and_code_not_values(client, caplog):
    caplog.set_level(logging.INFO, logger="barneloggen")
    await client.get("/api/_test/items/child-123?navn=Emma")
    lines = _lines(caplog)
    assert len(lines) == 1
    assert "/api/_test/items/{item_id}" in lines[0]
    assert "404" in lines[0] and "code=not_found" in lines[0]
    assert "child-123" not in lines[0] and "Emma" not in lines[0]


async def test_health_success_is_not_logged_at_info(client, caplog):
    caplog.set_level(logging.INFO, logger="barneloggen")
    await client.get("/api/health")
    assert _lines(caplog) == []


async def test_unhandled_exception_logs_type_only(client, caplog):
    caplog.set_level(logging.INFO)
    res = await client.get("/api/_test/crash")
    assert res.status_code == 500
    assert res.json() == {"error": {"code": "internal_error", "message": "Internal server error"}}
    assert all("Emma" not in r.getMessage() and not r.exc_info for r in caplog.records)
