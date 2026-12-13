import asyncio
import uuid

import pytest
from click.testing import CliRunner
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine

from app.modules.identity import service
from app.modules.identity.models import User
from app.seed.demo import reset_demo_in


async def test_reset_demo_is_idempotent_and_leaves_real_users(session):
    real = await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    await session.commit()
    for _ in range(2):
        await reset_demo_in(session)
        await session.commit()
    demos = (await session.execute(select(func.count()).select_from(User).where(User.is_demo))).scalar_one()
    assert demos == 1
    again = await session.get(User, real.id)
    assert again is not None and again.password_hash == real.password_hash and not again.is_demo


async def test_create_user_rejects_duplicates_and_demo_email(session):
    await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    with pytest.raises(service.UserExistsError):
        await service.create_user(session, " OLA@eksempel.no", "riktig-passord")
    with pytest.raises(service.UserExistsError):
        await service.create_user(session, service.DEMO_EMAIL, "riktig-passord")


@pytest.mark.parametrize(("email", "password"), [("ikke-epost", "riktig-passord"), ("a@b.no", "kort"), ("a@b.no", "x" * 73)])
async def test_create_user_validates_input(session, email, password):
    with pytest.raises(ValueError):
        await service.create_user(session, email, password)


@pytest.mark.parametrize(("email", "password"), [("a\u0000b@c.no", "riktig-passord"), ("a" * 320 + "@b.no", "riktig-passord")])
async def test_create_user_rejects_unstorable_emails(session, email, password):
    with pytest.raises(ValueError):
        await service.create_user(session, email, password)


async def test_database_allows_only_one_demo_user(session):
    await reset_demo_in(session)
    await session.flush()
    with pytest.raises(IntegrityError):
        async with session.begin_nested():
            session.add(User(email="demo2@barneloggen.local", password_hash=None, is_demo=True))
            await session.flush()


def test_create_user_cli(monkeypatch, migrated_test_db):
    """The real command against the test database: stores the user, refuses a duplicate and a short password."""
    from app.cli import cli
    from app.core.config import get_settings

    monkeypatch.setenv("DATABASE_URL", migrated_test_db)
    get_settings.cache_clear()
    email = f"cli-{uuid.uuid4().hex[:8]}@eksempel.no"
    runner = CliRunner()
    try:
        first = runner.invoke(cli, ["create-user", "--email", email, "--password", "riktig-passord"])
        assert first.exit_code == 0, first.output
        again = runner.invoke(cli, ["create-user", "--email", email.upper(), "--password", "riktig-passord"])
        assert again.exit_code != 0 and "already exists" in again.output and "Traceback" not in again.output
        short = runner.invoke(cli, ["create-user", "--email", "kort@eksempel.no", "--password", "kort"])
        assert short.exit_code != 0 and "at least 8" in short.output
        assert asyncio.run(_count_users(migrated_test_db, email)) == 1
    finally:
        asyncio.run(_delete_user(migrated_test_db, email))
        get_settings.cache_clear()


async def _count_users(url: str, email: str) -> int:
    engine = create_async_engine(url)
    try:
        async with engine.connect() as conn:
            return (await conn.execute(select(func.count()).select_from(User).where(User.email == email))).scalar_one()
    finally:
        await engine.dispose()


async def _delete_user(url: str, email: str) -> None:
    engine = create_async_engine(url)
    try:
        async with engine.begin() as conn:
            await conn.execute(delete(User).where(User.email == email))
    finally:
        await engine.dispose()
