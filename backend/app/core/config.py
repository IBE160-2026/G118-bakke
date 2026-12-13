"""Application configuration, read from the environment (AD-18)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DATABASE_URL = "postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen"
DEFAULT_TEST_DATABASE_URL = "postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test"
DEFAULT_JWT_SECRET = "local-dev-secret-change-me-never-use-in-production"
# The repo-root .env (if any) is read first, then one in the working directory.
REPO_ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"


def to_asyncpg_url(url: str) -> str:
    """Rewrite plain Postgres URLs (as Railway provides them) to the asyncpg driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+asyncpg://" + url[len(prefix) :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(REPO_ROOT_ENV, ".env"), extra="ignore")

    app_env: Literal["local", "production"] = "local"
    database_url: str = DEFAULT_DATABASE_URL
    test_database_url: str = DEFAULT_TEST_DATABASE_URL

    jwt_secret: str = DEFAULT_JWT_SECRET
    access_token_expire_minutes: int = Field(43_200, gt=0)

    openrouter_api_key: str | None = None
    openrouter_model: str = "mistralai/mistral-small-2603"
    ai_timeout_seconds: float = 10.0

    demo_tz: str = "Europe/Oslo"

    host: str = "0.0.0.0"
    port: int = 8000

    @field_validator("database_url", "test_database_url")
    @classmethod
    def _asyncpg_scheme(cls, value: str) -> str:
        return to_asyncpg_url(value)

    @field_validator("openrouter_api_key")
    @classmethod
    def _blank_key_is_none(cls, value: str | None) -> str | None:
        return (value or "").strip() or None

    @field_validator("jwt_secret")
    @classmethod
    def _strip_secret(cls, value: str) -> str:
        # One normalised value, used both by the guard below and for signing.
        return value.strip()

    @model_validator(mode="after")
    def _require_secret_outside_local(self) -> "Settings":
        # AD-6: never run outside local with a public signing secret.
        secret = self.jwt_secret
        if self.app_env != "local" and (secret == DEFAULT_JWT_SECRET or len(secret.encode()) < 32):
            raise ValueError("JWT_SECRET must be a non-default value of at least 32 bytes when APP_ENV is not local")
        return self

    @property
    def ai_mode(self) -> Literal["mock", "openrouter"]:
        return "openrouter" if self.openrouter_api_key else "mock"

    @property
    def ai_model(self) -> str | None:
        return self.openrouter_model if self.ai_mode == "openrouter" else None


@lru_cache
def get_settings() -> Settings:
    return Settings()
