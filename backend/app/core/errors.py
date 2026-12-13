"""One error envelope and a closed code registry (AD-16, AD-24).

Every non-2xx response is ``{"error": {"code", "message", "fields"?, "details"?}}``.
``message`` is English and meant for debugging; the frontend maps ``code`` to bokmål.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException


class ErrorCode(StrEnum):
    validation_error = "validation_error"
    unauthorized = "unauthorized"
    invalid_credentials = "invalid_credentials"
    not_found = "not_found"
    rate_limited = "rate_limited"
    conflict = "conflict"
    sleep_overlap = "sleep_overlap"
    sleep_end_before_start = "sleep_end_before_start"
    sleep_already_completed = "sleep_already_completed"
    in_future = "in_future"
    internal_error = "internal_error"


class SleepConflict(BaseModel):
    """The sleep a write would overlap (AD-8). ``ended_at`` is null while that sleep is open."""

    id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None


class ErrorDetails(BaseModel):
    """Machine-readable extras of an error. Typed so the generated client needs no hand-written type (AD-4)."""

    conflict: SleepConflict | None = Field(
        default=None, description="sleep_overlap only; absent when the database constraint caught the overlap."
    )


class ErrorBody(BaseModel):
    code: ErrorCode
    message: str
    fields: dict[str, str] | None = None
    details: ErrorDetails | None = None


class ErrorEnvelope(BaseModel):
    error: ErrorBody


class ApiError(Exception):
    """Raise from services and routers to return an envelope with a registry code."""

    def __init__(
        self,
        status_code: int,
        code: ErrorCode,
        message: str,
        *,
        fields: dict[str, str] | None = None,
        details: ErrorDetails | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.fields = fields
        self.details = details
        self.headers = headers


_LOCATION_ROOTS = {"body", "query", "path", "header", "cookie"}

_STATUS_CODES = {
    401: ErrorCode.unauthorized,
    403: ErrorCode.unauthorized,
    404: ErrorCode.not_found,
    405: ErrorCode.not_found,
    409: ErrorCode.conflict,
    422: ErrorCode.validation_error,
    429: ErrorCode.rate_limited,
}


def flatten_loc(loc: tuple[Any, ...] | list[Any], drop: frozenset[str] = frozenset()) -> str:
    """Turn a Pydantic error location into a flat field path such as ``items[0].amount``.

    The request location (``body``, ``query`` …) is removed. ``drop`` names extra
    segments to skip, such as discriminated-union tags (AD-10).
    """
    parts = list(loc)
    if parts and parts[0] in _LOCATION_ROOTS:
        parts = parts[1:]
    path = ""
    for part in parts:
        if isinstance(part, int):
            path += f"[{part}]"
        elif part in drop:
            continue
        else:
            path += f".{part}" if path else str(part)
    return path


def error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    *,
    fields: dict[str, str] | None = None,
    details: ErrorDetails | None = None,
    request: Request | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    if request is not None:
        request.state.error_code = code.value
    body = ErrorEnvelope(error=ErrorBody(code=code, message=message, fields=fields, details=details))
    content = body.model_dump(mode="json", exclude_none=True, exclude={"error": {"details"}})
    if details is not None:
        # Empty extras are left out, but a null inside one is data (an open conflict's ended_at).
        extras = {key: value for key, value in details.model_dump(mode="json").items() if value is not None}
        if extras:
            content["error"]["details"] = extras
    return JSONResponse(status_code=status_code, content=content, headers=headers)


def _sqlstate(exc: IntegrityError) -> str | None:
    orig = exc.orig
    for candidate in (orig, getattr(orig, "__cause__", None)):
        if candidate is None:
            continue
        state = getattr(candidate, "sqlstate", None) or getattr(candidate, "pgcode", None)
        if state:
            return str(state)
    return None


async def _api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return error_response(
        exc.status_code,
        exc.code,
        exc.message,
        fields=exc.fields,
        details=exc.details,
        request=request,
        headers=exc.headers,
    )


async def _validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    fields: dict[str, str] = {}
    for err in exc.errors():
        path = flatten_loc(err.get("loc", ()))
        if not path or path.startswith("[") or err.get("type") == "json_invalid":
            path = "body"
        fields.setdefault(path, str(err.get("msg", "Invalid value")))
    return error_response(422, ErrorCode.validation_error, "Request validation failed", fields=fields, request=request)


async def _http_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    status = exc.status_code
    code = _STATUS_CODES.get(status)
    if code is None:
        code = ErrorCode.internal_error if status >= 500 else ErrorCode.validation_error
    message = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return error_response(status, code, message, request=request, headers=getattr(exc, "headers", None))


async def _integrity_handler(request: Request, exc: IntegrityError) -> JSONResponse:
    state = _sqlstate(exc)
    if state == "23P01":
        return error_response(409, ErrorCode.sleep_overlap, "Sleep interval overlaps another sleep", request=request)
    if state == "23505":
        return error_response(409, ErrorCode.conflict, "Unique constraint violated", request=request)
    if state == "23503":
        # A referenced row vanished concurrently (e.g. the child was deleted).
        return error_response(409, ErrorCode.conflict, "Referenced row no longer exists", request=request)
    return error_response(500, ErrorCode.internal_error, "Database integrity error", request=request)


async def _unhandled_handler(request: Request, exc: Exception) -> JSONResponse:
    return error_response(500, ErrorCode.internal_error, "Internal server error", request=request)


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, _api_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RequestValidationError, _validation_handler)  # type: ignore[arg-type]
    app.add_exception_handler(StarletteHTTPException, _http_handler)  # type: ignore[arg-type]
    app.add_exception_handler(IntegrityError, _integrity_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, _unhandled_handler)
