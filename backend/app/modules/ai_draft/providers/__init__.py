"""Draft providers (AD-14). `select_provider()` picks one from the configuration."""

from app.core.config import Settings
from app.modules.ai_draft.providers.base import DraftProvider, UnconfiguredProvider
from app.modules.ai_draft.providers.mock import MockProvider


def select_provider(settings: Settings) -> DraftProvider:
    """MockProvider without `OPENROUTER_API_KEY`; otherwise the real provider (Story 4.3)."""
    if settings.ai_mode == "mock":
        return MockProvider()
    return UnconfiguredProvider()


__all__ = ["DraftProvider", "MockProvider", "UnconfiguredProvider", "select_provider"]
