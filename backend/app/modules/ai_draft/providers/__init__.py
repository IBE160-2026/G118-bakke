"""Draft providers (AD-14). `select_provider()` picks one from the configuration."""

from app.core.config import Settings
from app.modules.ai_draft.providers.base import DraftProvider
from app.modules.ai_draft.providers.mock import MockProvider


def select_provider(settings: Settings) -> DraftProvider:
    """MockProvider without `OPENROUTER_API_KEY`; otherwise the OpenRouter provider."""
    if settings.ai_mode == "mock" or settings.openrouter_api_key is None:
        return MockProvider()
    # Imported here, so Mock Mode never loads pydantic-ai.
    from app.modules.ai_draft.providers.openrouter import openrouter_provider

    return openrouter_provider(settings.openrouter_api_key, settings.openrouter_model, settings.ai_timeout_seconds)


__all__ = ["DraftProvider", "MockProvider", "select_provider"]
