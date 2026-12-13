"""Barneloggen command line: ``python -m app.cli <command>``."""

import asyncio
import logging
from pathlib import Path

import click
import uvicorn
from alembic import command
from alembic.config import Config

from app.core.config import get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.logging import configure_logging
from app.modules.identity import service as identity_service
from app.seed.demo import reset_demo

BACKEND_DIR = Path(__file__).resolve().parent.parent
logger = logging.getLogger("barneloggen.cli")


def _migrate() -> None:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    # Keep the app's logging setup; alembic.ini would otherwise silence it.
    cfg.attributes["configure_logger"] = False
    command.upgrade(cfg, "head")


def _log_modes() -> None:
    settings = get_settings()
    logger.info("app_env=%s ai_mode=%s", settings.app_env, settings.ai_mode)


async def _reset_demo_and_dispose() -> None:
    try:
        await reset_demo()
    finally:
        await dispose_engine()  # the engine is bound to this event loop


def _prepare() -> None:
    configure_logging()
    _log_modes()
    _migrate()
    asyncio.run(_reset_demo_and_dispose())


@click.group()
def cli() -> None:
    """Barneloggen backend commands."""


@cli.command()
def start() -> None:
    """Migrate, reset the demo account, then serve."""
    _prepare()
    settings = get_settings()
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, access_log=False)


@cli.command()
def dev() -> None:
    """Like start, but with auto-reload for development."""
    _prepare()
    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        access_log=False,
        reload=True,
        reload_dirs=[str(BACKEND_DIR / "app")],
    )


@cli.command("reset-demo")
def reset_demo_command() -> None:
    """Wipe and regenerate the demo account's data. Real Accounts are never touched."""
    configure_logging()
    asyncio.run(_reset_demo_and_dispose())


async def _create_user(email: str, password: str) -> str:
    try:
        async with get_sessionmaker()() as session:
            user = await identity_service.create_user(session, email, password)
            await session.commit()
            return user.email
    finally:
        await dispose_engine()


@cli.command("create-user")
@click.option("--email", prompt="E-post")
@click.password_option("--password", prompt="Passord", confirmation_prompt="Gjenta passord")
def create_user_command(email: str, password: str) -> None:
    """Create a Real Account. There is no sign-up endpoint (AD-6)."""
    try:
        created = asyncio.run(_create_user(email, password))
    except identity_service.UserExistsError as exc:
        raise click.ClickException(f"A user with email {exc} already exists") from exc
    except ValueError as exc:
        raise click.ClickException(str(exc)) from exc
    click.echo(f"Created user {created}")


if __name__ == "__main__":
    cli()
