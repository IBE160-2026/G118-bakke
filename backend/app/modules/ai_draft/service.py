"""The stateless AI Draft service (AD-12, AD-14, AD-15).

It never sees a repository, a DB session or a child row: the router passes the
child's name and nickname as plain strings. It redacts them, asks the provider,
and runs the guard. Nothing here logs a sentence, a name or a draft.
"""

import asyncio
import logging
import re
import unicodedata
from collections.abc import Iterable
from datetime import time

from app.modules.ai_draft.guard import guard_draft
from app.modules.ai_draft.providers.base import DraftProvider
from app.modules.ai_draft.schemas import DraftRequest, GuardedDraft, MealDraft, ProviderInput

logger = logging.getLogger("barneloggen.ai_draft")

REDACTED = "barnet"
# A genitive after the name is swallowed too: "Emmas", "Emma's", "Jonas'".
_GENITIVE = r"(?:['’]s|s|['’])?"


def redact_child_names(sentence: str, names: Iterable[str | None]) -> str:
    """Replace each name with "barnet": case-insensitive, never inside a longer word (AD-15)."""
    text = unicodedata.normalize("NFC", sentence)
    cleaned = {" ".join(unicodedata.normalize("NFC", name).split()) for name in names if name and name.strip()}
    for name in sorted(cleaned, key=lambda n: (-len(n), n)):
        # "Anne-Marie", "Anne Marie" and "anne  marie" are one name.
        body = r"[\s-]+".join(re.escape(part) for part in re.split(r"[\s-]+", name) if part)
        if not body:
            continue
        text = re.sub(rf"(?<!\w){body}{_GENITIVE}(?!\w)", REDACTED, text, flags=re.IGNORECASE)
    return text


async def create_meal_draft(
    body: DraftRequest,
    *,
    child_name: str,
    child_nickname: str | None,
    provider: DraftProvider,
    timeout_seconds: float,
) -> GuardedDraft:
    """Redact, ask the provider, guard. A provider error or timeout gives `fallback` (HTTP 200)."""
    sentence = redact_child_names(body.sentence, (child_name, child_nickname))
    request = ProviderInput(
        sentence=sentence, meal_type_hint=body.meal_type, client_local_time=body.client_local_time
    )
    try:
        async with asyncio.timeout(timeout_seconds):
            raw = await provider.draft(request)
        # Revalidate: a provider may hand back another type or a draft changed after construction.
        draft = None if raw is None else MealDraft.model_validate(_as_dict(raw))
    except Exception as exc:  # AD-14: any failure falls back; log the type only, never the input
        logger.warning("ai draft provider failed: %s", type(exc).__name__)
        return GuardedDraft.fallback()
    try:
        return guard_draft(
            sentence,
            draft,
            meal_type_hint=body.meal_type,
            client_local_time=time.fromisoformat(body.client_local_time),
        )
    except Exception as exc:  # never block logging: an empty draft beats a 500 (AD-14)
        logger.error("ai draft guard failed: %s", type(exc).__name__)
        return GuardedDraft.fallback()


def _as_dict(raw: object) -> dict:
    if not isinstance(raw, MealDraft):
        raise TypeError("provider returned something other than MealDraft")
    return raw.model_dump()
