"""The provider seam (AD-14): anything that turns a `ProviderInput` into a `MealDraft`."""

from typing import Protocol

from app.modules.ai_draft.schemas import MealDraft, ProviderInput


class DraftProvider(Protocol):
    """Fills `MealDraft` from the redacted sentence. The guard checks the result.

    Return None when there is nothing to offer; raise on failure. The service turns
    any exception and a timeout into a `fallback` draft, so a provider never needs to.
    """

    async def draft(self, request: ProviderInput) -> MealDraft | None: ...


class ProviderNotConfiguredError(RuntimeError):
    """`OPENROUTER_API_KEY` is set, but no real provider exists yet (Story 4.3)."""


class UnconfiguredProvider:
    """Stands in while `OPENROUTER_API_KEY` is set but the real provider is not built (Story 4.3).

    It always fails, so the endpoint answers `fallback` instead of quietly serving
    mock drafts while `/api/health` reports `ai_mode: "openrouter"`. The failure log
    names `ProviderNotConfiguredError`, so it is not mistaken for an outage.
    """

    async def draft(self, request: ProviderInput) -> MealDraft | None:
        raise ProviderNotConfiguredError("The OpenRouter provider is not available yet")
