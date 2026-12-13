"""Demo seed (AD-17).

``reset_demo`` makes sure the single demo user exists, deletes the demo user's children
(child-owned rows such as sleeps, meals and meal items follow by FK cascade) and then the
demo user's foods, creates the fictional demo child again and writes about four weeks of
generated sleep for it (``seed.generator``), all in one transaction. Real Accounts are never
touched. The seed is the one documented writer across slices, and it writes through each
slice's service, so every sleep passes the sleep service's rules and its ``overlaps()`` check.
"""

import logging
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.meals import service as meals_service
from app.modules.sleep import service as sleep_service
from app.modules.sleep.schemas import SleepCreate
from app.seed.generator import generate_demo_sleeps

logger = logging.getLogger("barneloggen.seed")

# Fictional. Never put a real child's details here.
DEMO_CHILD_NAME = "Emma"
# 280 days is always nine whole calendar months, so the demo reads "9 måneder".
DEMO_CHILD_AGE_DAYS = 280


def _demo_tz() -> ZoneInfo:
    return ZoneInfo(get_settings().demo_tz)


def demo_today(now: datetime | None = None) -> date:
    """Today in DEMO_TZ: the seed is the one place on the server that uses a local day (AD-17)."""
    tz = _demo_tz()
    return (now.astimezone(tz) if now else datetime.now(tz)).date()


async def reset_demo_in(session: AsyncSession, now: datetime | None = None) -> User:
    """Reset the demo account inside ``session`` (one transaction, committed by the caller).

    ``now`` (aware; default the current time) fixes both the birth date and the generated
    sleeps, so one reset uses one clock reading. Returns the demo user.
    """
    now = now if now is not None else datetime.now(UTC)
    demo = await identity_service.ensure_demo_user(session)
    await children_service.delete_all_for_user(session, demo.id)
    # After the children: their meal items reference the foods.
    await meals_service.delete_all_foods_for_user(session, demo.id)
    birth_date = demo_today(now) - timedelta(days=DEMO_CHILD_AGE_DAYS)
    child = await children_service.create_child(
        session, demo.id, ChildCreate(name=DEMO_CHILD_NAME, birth_date=birth_date)
    )
    sleeps = generate_demo_sleeps(now, _demo_tz())
    for sleep in sleeps:
        await sleep_service.create_sleep(
            session, child.id, SleepCreate(started_at=sleep.started_at, ended_at=sleep.ended_at, quality=sleep.quality)
        )
    logger.info("reset-demo: %d demo sleeps", len(sleeps))
    return demo


async def reset_demo() -> None:
    async with get_sessionmaker()() as session:
        await reset_demo_in(session)
        await session.commit()
    logger.info("reset-demo: demo account ready")
