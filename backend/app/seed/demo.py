"""Demo seed (AD-17).

``reset_demo`` makes sure the single demo user exists. Story 1.4 adds wiping and
regenerating the demo user's children; Real Accounts are never touched.
"""

import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_sessionmaker
from app.modules.identity import service as identity_service

logger = logging.getLogger("barneloggen.seed")


async def reset_demo_in(session: AsyncSession) -> None:
    """Reset the demo account inside ``session`` (one transaction, committed by the caller)."""
    await identity_service.ensure_demo_user(session)


async def reset_demo() -> None:
    async with get_sessionmaker()() as session:
        await reset_demo_in(session)
        await session.commit()
    logger.info("reset-demo: demo account ready")
