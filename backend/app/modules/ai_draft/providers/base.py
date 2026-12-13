"""The provider seam (AD-14): anything that turns a `ProviderInput` into a `MealDraft`."""

from typing import Protocol

from app.modules.ai_draft.schemas import MealDraft, ProviderInput


class DraftProvider(Protocol):
    """Fills `MealDraft` from the redacted sentence. The guard checks the result.

    Return None when there is nothing to offer; raise on failure. The service turns
    any exception and a timeout into a `fallback` draft, so a provider never needs to.
    """

    async def draft(self, request: ProviderInput) -> MealDraft | None: ...
