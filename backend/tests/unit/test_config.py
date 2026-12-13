import pytest

from app.core.config import Settings, to_asyncpg_url
from app.core.errors import flatten_loc


@pytest.mark.parametrize(
    "url",
    ["postgres://u:p@h:5432/d", "postgresql://u:p@h:5432/d", "postgresql+asyncpg://u:p@h:5432/d"],
)
def test_database_urls_use_asyncpg(url):
    assert to_asyncpg_url(url) == "postgresql+asyncpg://u:p@h:5432/d"


def test_settings_rewrite_database_url():
    assert Settings(database_url="postgres://u:p@h/d").database_url == "postgresql+asyncpg://u:p@h/d"


@pytest.mark.parametrize("key", ["", "   "])
def test_blank_key_means_mock_mode(key):
    s = Settings(_env_file=None, openrouter_api_key=key)
    assert s.ai_mode == "mock" and s.ai_model is None


def test_flatten_loc():
    assert flatten_loc(("body", "items", 0, "amount")) == "items[0].amount"
    assert flatten_loc(("body", "solids", "items", 1, "name"), drop=frozenset({"solids"})) == "items[1].name"
    assert flatten_loc(("query", "from")) == "from"
