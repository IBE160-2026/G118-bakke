"""Demo seed (AD-17).

``reset_demo`` wipes and regenerates the demo user's data. Until the demo user exists
(Story 1.3) there is nothing to reset, so it only reports that.
"""

import logging

logger = logging.getLogger("barneloggen.seed")


async def reset_demo() -> None:
    logger.info("reset-demo: no demo user yet, nothing to reset")
