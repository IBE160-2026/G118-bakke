import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from click.testing import CliRunner
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine

from app.modules.children import service as children_service
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service
from app.modules.identity.models import User
from app.modules.meals import service as meals_service
from app.modules.meals.models import Food, MealItem
from app.modules.meals.schemas import SolidsCreate
from app.seed.demo import DEMO_CHILD_NAME, demo_today, reset_demo_in
from app.seed.generator import FOODS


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


async def test_reset_demo_recreates_one_demo_child_and_leaves_real_children(session):
    real = await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    real_child = await children_service.create_child(
        session, real.id, ChildCreate(name="Ekte", birth_date=date(2026, 1, 2), nickname="Ekta", comment="Notat")
    )
    before = (real_child.id, real_child.name, real_child.birth_date, real_child.nickname, real_child.comment, real_child.created_at)
    await session.commit()

    # A fixed clock, so the check below cannot cross midnight in Oslo.
    now = datetime(2026, 12, 12, 11, 0, tzinfo=UTC)
    for _ in range(2):
        demo = await reset_demo_in(session, now)
        await session.commit()

    demo_children = (await session.execute(select(Child).where(Child.user_id == demo.id))).scalars().all()
    assert len(demo_children) == 1 and demo_children[0].name == DEMO_CHILD_NAME
    assert demo_children[0].birth_date == date(2026, 3, 7) == demo_today(now) - timedelta(days=280)
    real_id = real.id
    session.expire_all()
    real_rows = (await session.execute(select(Child).where(Child.user_id == real_id))).scalars().all()
    assert [(c.id, c.name, c.birth_date, c.nickname, c.comment, c.created_at) for c in real_rows] == [before]


async def test_reset_demo_replaces_demo_edits(session):
    await reset_demo_in(session)
    demo = await service.ensure_demo_user(session)
    await children_service.create_child(session, demo.id, ChildCreate(name="Ekstra", birth_date=date(2026, 1, 1)))
    await session.commit()
    await reset_demo_in(session)
    await session.commit()
    names = (await session.execute(select(Child.name).where(Child.user_id == demo.id))).scalars().all()
    assert names == [DEMO_CHILD_NAME]


async def test_reset_demo_deletes_demo_foods_and_keeps_real_foods(session):
    real = await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    real_child = await children_service.create_child(session, real.id, ChildCreate(name="Ekte", birth_date=date(2026, 1, 2)))
    started = datetime.now(UTC) - timedelta(hours=1)
    real_meal, _ = await meals_service.create_meal(
        session, real.id, real_child.id, SolidsCreate(meal_type="solids", started_at=started, items=[{"name": "Banan"}])
    )
    await reset_demo_in(session)
    demo = await service.ensure_demo_user(session)
    demo_child = (await session.execute(select(Child).where(Child.user_id == demo.id))).scalar_one()
    await meals_service.create_meal(
        session, demo.id, demo_child.id, SolidsCreate(meal_type="solids", started_at=started, items=[{"name": "Kiwi"}])
    )
    await session.commit()

    await reset_demo_in(session)
    await session.commit()

    foods = (await session.execute(select(Food.user_id, Food.name).order_by(Food.name))).all()
    assert (demo.id, "Kiwi") not in foods
    assert [(u, n) for u, n in foods if u == real.id] == [(real.id, "Banan")]
    # The demo user's foods are exactly the generated ones (Story 3.4), under their own rows.
    assert {n for u, n in foods if u == demo.id} == {f.name for f in FOODS if f.intro_offset > 0}
    real_items = (await session.execute(select(MealItem.id).where(MealItem.meal_entry_id == real_meal.id))).scalars().all()
    assert real_items == [real_meal.items[0].id]


def test_demo_today_uses_the_demo_time_zone():
    # 23:30 UTC on 31 December is already 1 January in Oslo.
    assert demo_today(datetime(2026, 12, 31, 23, 30, tzinfo=UTC)) == date(2027, 1, 1)


async def test_create_user_rejects_duplicates_and_demo_email(session):
    await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    with pytest.raises(service.UserExistsError):
        await service.create_user(session, " OLA@eksempel.no", "riktig-passord")
    with pytest.raises(service.UserExistsError):
        await service.create_user(session, service.DEMO_EMAIL, "riktig-passord")


@pytest.mark.parametrize(
    ("email", "password", "field"),
    [
        ("ikke-epost", "riktig-passord", "email"),
        ("ola@", "riktig-passord", "email"),
        ("a b@c.no", "riktig-passord", "email"),
        ("a@b.no", "kort", "password"),
        ("a@b.no", "x" * 73, "password"),
    ],
)
async def test_create_user_validates_input(session, email, password, field):
    # The same rules as sign-up in the app (Story 1.6); still a ValueError for the CLI.
    with pytest.raises(service.InvalidAccountInput) as exc:
        await service.create_user(session, email, password)
    assert isinstance(exc.value, ValueError) and exc.value.field == field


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
