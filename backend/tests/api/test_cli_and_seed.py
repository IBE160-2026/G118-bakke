import pytest
from sqlalchemy import func, select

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
