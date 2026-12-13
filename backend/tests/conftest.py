"""Shared fixtures: an ASGI client and a rollback-per-test session on TEST_DATABASE_URL (AD-22)."""

from collections.abc import AsyncIterator

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession, create_async_engine

from app.core import ratelimit
from app.core.config import get_settings
from app.core.db import get_session
from app.main import create_app


@pytest.fixture(scope="session")
def migrated_test_db() -> str:
    """Bring TEST_DATABASE_URL to the latest migration once per run (sync: alembic runs its own loop)."""
    from alembic import command
    from alembic.config import Config

    from app.cli import BACKEND_DIR

    url = get_settings().test_database_url
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["configure_logger"] = False
    cfg.attributes["database_url"] = url
    command.upgrade(cfg, "head")
    return url


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    ratelimit.reset_all()
    yield
    ratelimit.reset_all()


@pytest.fixture(scope="session")
async def engine(migrated_test_db: str) -> AsyncIterator[AsyncEngine]:
    eng = create_async_engine(migrated_test_db)
    yield eng
    await eng.dispose()


@pytest.fixture
async def connection(engine: AsyncEngine) -> AsyncIterator[AsyncConnection]:
    async with engine.connect() as conn:
        trans = await conn.begin()
        try:
            yield conn
        finally:
            if trans.is_active:
                await trans.rollback()


@pytest.fixture
async def session(connection: AsyncConnection) -> AsyncIterator[AsyncSession]:
    # Commits inside the test only release a savepoint; the outer transaction is rolled back.
    async with AsyncSession(
        bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
    ) as sess:
        yield sess


@pytest.fixture
def app():
    return create_app()


@pytest.fixture
async def client(app, session: AsyncSession) -> AsyncIterator[httpx.AsyncClient]:
    async def _session_override() -> AsyncIterator[AsyncSession]:
        yield session

    app.dependency_overrides[get_session] = _session_override
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
