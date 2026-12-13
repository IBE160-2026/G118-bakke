"""Demo seed (AD-17).

``reset_demo`` makes sure the single demo user exists, deletes the demo user's children
(child-owned rows follow by FK cascade) and creates the fictional demo child again, all in
one transaction. Real Accounts are never touched. The seed is the one documented writer
across slices, and it writes through each slice's service.
"""

import logging
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from app.modules.identity.models import User

logger = logging.getLogger("barneloggen.seed")

# Fictional. Never put a real child's details here.
DEMO_CHILD_NAME = "Emma"
# 280 days is always nine whole calendar months, so the demo reads "9 måneder".
DEMO_CHILD_AGE_DAYS = 280


def demo_today(now: datetime | None = None) -> date:
    """Today in DEMO_TZ: the seed is the one place on the server that uses a local day (AD-17)."""
    tz = ZoneInfo(get_settings().demo_tz)
    return (now.astimezone(tz) if now else datetime.now(tz)).date()


async def reset_demo_in(session: AsyncSession, now: datetime | None = None) -> User:
    """Reset the demo account inside ``session`` (one transaction, committed by the caller).

    Returns the demo user.
    """
    demo = await identity_service.ensure_demo_user(session)
    await children_service.delete_all_for_user(session, demo.id)
    birth_date = demo_today(now) - timedelta(days=DEMO_CHILD_AGE_DAYS)
    await children_service.create_child(session, demo.id, ChildCreate(name=DEMO_CHILD_NAME, birth_date=birth_date))
    return demo


async def reset_demo() -> None:
    async with get_sessionmaker()() as session:
        await reset_demo_in(session)
        await session.commit()
    logger.info("reset-demo: demo account ready")
