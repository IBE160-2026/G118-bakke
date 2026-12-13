from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.db import dispose_engine
from app.core.errors import ErrorEnvelope, register_error_handlers
from app.core.logging import RequestLogMiddleware, configure_logging
from app.modules.ai_draft.router import router as ai_draft_router
from app.modules.children.router import router as children_router
from app.modules.diapers.router import router as diapers_router
from app.modules.health.router import router as health_router
from app.modules.identity.router import router as identity_router
from app.modules.meals.router import foods_router
from app.modules.meals.router import router as meals_router
from app.modules.overview.router import router as overview_router
from app.modules.sleep.router import router as sleep_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        lifespan=lifespan,
        title="Barneloggen API",
        version="0.1.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
        # Every non-2xx response uses the AD-16 envelope; documenting it as the default
        # response puts ErrorEnvelope and ErrorCode into the generated frontend schema.
        responses={"default": {"model": ErrorEnvelope, "description": "Error envelope"}},
    )
    register_error_handlers(app)
    app.add_middleware(RequestLogMiddleware)
    app.include_router(health_router)
    app.include_router(identity_router)
    app.include_router(children_router)
    app.include_router(ai_draft_router)
    app.include_router(sleep_router)
    app.include_router(meals_router)
    app.include_router(foods_router)
    app.include_router(diapers_router)
    app.include_router(overview_router)
    return app


app = create_app()
