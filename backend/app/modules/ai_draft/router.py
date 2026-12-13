"""`POST /api/children/{child_id}/ai/meal-draft` (AD-12): a draft, never stored."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_owned_child, require_same_origin
from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.core.ratelimit import ai_drafts_per_user
from app.modules.ai_draft import service
from app.modules.ai_draft.providers import DraftProvider, select_provider
from app.modules.ai_draft.schemas import DraftRequest, GuardedDraft

router = APIRouter(prefix="/api/children/{child_id}/ai", tags=["ai_draft"])


def get_provider(settings: Settings = Depends(get_settings)) -> DraftProvider:
    return select_provider(settings)


@router.post(
    "/meal-draft",
    response_model=GuardedDraft,
    dependencies=[Depends(require_same_origin)],
    summary="Draft a meal from one sentence",
    description="Returns a guarded, unsaved draft. Nothing is stored; save through the meals endpoint.",
)
async def create_meal_draft(
    body: DraftRequest,
    child=Depends(require_owned_child),
    session: AsyncSession = Depends(get_session),
    provider: DraftProvider = Depends(get_provider),
    settings: Settings = Depends(get_settings),
) -> GuardedDraft:
    # Only the name and nickname reach the stateless service (AD-12, AD-15).
    owner_id, name, nickname = child.user_id, child.name, child.nickname
    # Hand the DB connection back before a provider call that may take AI_TIMEOUT_SECONDS.
    await session.close()
    # Keyed on the owner, so all demo visitors share the demo user's bucket (AD-20).
    ai_drafts_per_user.check_and_hit(str(owner_id))
    return await service.create_meal_draft(
        body,
        child_name=name,
        child_nickname=nickname,
        provider=provider,
        timeout_seconds=settings.ai_timeout_seconds,
    )
