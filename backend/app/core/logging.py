"""Request logging that records only method, route template, status, error code and duration.

Never log bodies, query strings, child names or entry values (Consistency Conventions: Logging).
"""

import json
import logging
import time

from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("barneloggen.request")


def configure_logging() -> None:
    """Idempotent; also called from create_app so uvicorn's reload worker logs too."""
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    logging.getLogger("barneloggen").setLevel(logging.INFO)


_INTERNAL_ERROR_BODY = json.dumps(
    {"error": {"code": "internal_error", "message": "Internal server error"}}
).encode()


def _route_template(scope: Scope) -> str:
    route = scope.get("route")
    template = getattr(route, "path", None)
    return template or "<unmatched>"


class RequestLogMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()
        status = 500
        started = False

        async def send_wrapper(message: Message) -> None:
            nonlocal status, started
            if message["type"] == "http.response.start":
                status = message["status"]
                started = True
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        except Exception as exc:
            # Answer with the envelope here instead of re-raising: Starlette would otherwise
            # hand the exception to uvicorn, which logs a full traceback that can contain
            # SQL parameters and entry values. Log the exception type only.
            self._log(scope, 500, "internal_error", start)
            logger.error("unhandled %s on %s", type(exc).__name__, _route_template(scope))
            if not started:
                await send(
                    {
                        "type": "http.response.start",
                        "status": 500,
                        "headers": [(b"content-type", b"application/json")],
                    }
                )
                await send({"type": "http.response.body", "body": _INTERNAL_ERROR_BODY})
            return
        state = scope.get("state") or {}
        self._log(scope, status, state.get("error_code"), start)

    @staticmethod
    def _log(scope: Scope, status: int, code: str | None, start: float) -> None:
        duration_ms = (time.perf_counter() - start) * 1000
        template = _route_template(scope)
        # Healthchecks hit /api/health every few seconds; keep them out of the INFO log.
        level = logging.DEBUG if template == "/api/health" and status < 400 else logging.INFO
        logger.log(
            level,
            "%s %s %s code=%s %.1fms",
            scope.get("method", "-"),
            template,
            status,
            code or "-",
            duration_ms,
        )
