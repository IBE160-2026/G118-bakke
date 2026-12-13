"""Barneloggen command line: ``python -m app.cli <command>``."""

import asyncio
import logging
import os
import re
import shutil
import socket
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import click
import uvicorn
from alembic import command
from alembic.config import Config

from app.core.config import get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.logging import configure_logging
from app.modules.ai_draft import evaluation
from app.modules.ai_draft.providers import select_provider
from app.modules.identity import service as identity_service
from app.seed.demo import reset_demo

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
AI_FIXTURES_DIR = BACKEND_DIR / "tests" / "fixtures"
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
@click.option("--host", default=None, help="Bind address (default: HOST). Railway uses :: (AD-28).")
@click.option("--port", type=int, default=None, help="Port (default: PORT).")
def start(host: str | None, port: int | None) -> None:
    """Migrate, reset the demo account, then serve."""
    _prepare()
    settings = get_settings()
    bind_host = host if host is not None else settings.host
    bind_port = port if port is not None else settings.port
    if bind_host == "::":
        # asyncio binds "::" to IPv6 only; one dual-stack socket also takes IPv4 (Railway's
        # private network is IPv6, its healthcheck and newer environments may use IPv4).
        config = uvicorn.Config("app.main:app", access_log=False)
        uvicorn.Server(config).run(sockets=[dual_stack_socket(bind_port)])
        return
    uvicorn.run("app.main:app", host=bind_host, port=bind_port, access_log=False)


def dual_stack_socket(port: int) -> socket.socket:
    """A listening socket on [::]:port that accepts IPv4 too (IPV6_V6ONLY off)."""
    sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
    sock.bind(("::", port))
    sock.listen(2048)
    sock.set_inheritable(True)
    return sock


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
    """Create a Real Account; the same rules as signing up in the app (AD-6)."""
    try:
        created = asyncio.run(_create_user(email, password))
    except identity_service.UserExistsError as exc:
        raise click.ClickException(f"A user with email {exc} already exists") from exc
    except ValueError as exc:
        raise click.ClickException(str(exc)) from exc
    click.echo(f"Created user {created}")


# --- ai-eval (SM-2): the AI fixture sets against the real model ---


@cli.command("ai-eval")
@click.option(
    "--fixtures",
    "fixtures_dir",
    type=click.Path(file_okay=False, path_type=Path),
    default=AI_FIXTURES_DIR,
    show_default=True,
    help="Folder with ai_sentences.json, ai_ambiguous.json and ai_guardrail.json.",
)
def ai_eval(fixtures_dir: Path) -> None:
    """Score the real model on the AI fixture sets; exit 1 below 8 of 10 per meal type."""
    settings = get_settings()
    if settings.ai_mode != "openrouter":
        raise click.ClickException("ai-eval needs OPENROUTER_API_KEY (in .env or the shell); Mock Mode is not evaluated")
    try:
        cases = evaluation.load_cases(fixtures_dir)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise click.ClickException(f"Could not read the AI fixtures in {fixtures_dir}: {exc}") from exc
    total = sum(len(c) for c in cases.values())
    click.echo(f"Evaluating {settings.openrouter_model} on {total} sentences, one at a time ...")
    provider = select_provider(settings)

    def progress(result: evaluation.CaseResult) -> None:
        click.echo(f"  {'pass' if result.passed else 'FAIL'} {result.case_set}/{result.case_id}")

    report = asyncio.run(
        evaluation.run_eval(provider, cases, timeout_seconds=settings.ai_timeout_seconds, on_result=progress)
    )
    click.echo("\n".join(report.lines()))
    if not report.passed:
        raise SystemExit(1)


# --- backup (AD-28): pg_dump of the Railway database, run from the laptop ---

DEFAULT_BACKUP_DIR = Path.home() / "barneloggen-backups"
MIN_PG_DUMP_MAJOR = 18
PG_DUMP_IMAGE = "postgres:18"
PG_DUMP_ARGS = ("--format=custom", "--no-owner", "--no-privileges")
LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})
DUMP_MAGIC = b"PGDMP"
PG_CONNECT_TIMEOUT = "30"


@dataclass(frozen=True)
class DumpTarget:
    """Where pg_dump connects. Passed as libpq PG* variables, so the password never reaches argv."""

    host: str
    port: int
    user: str | None
    password: str | None
    dbname: str | None
    sslmode: str | None = None

    def pg_env(self, host: str | None = None) -> dict[str, str]:
        values = {
            "PGHOST": host or self.host,
            "PGPORT": str(self.port),
            "PGUSER": self.user,
            "PGPASSWORD": self.password,
            "PGDATABASE": self.dbname,
            "PGSSLMODE": self.sslmode,
            "PGCONNECT_TIMEOUT": PG_CONNECT_TIMEOUT,  # an unreachable host fails instead of hanging
        }
        return {name: value for name, value in values.items() if value}


def parse_backup_url(url: str | None) -> DumpTarget:
    """Validate a Postgres URL for pg_dump; a driver suffix such as ``+asyncpg`` is dropped."""
    url = (url or "").strip()
    if not url:
        raise click.ClickException("Set DATABASE_PUBLIC_URL (or pass --database-url) to the database's public URL")
    scheme, sep, rest = url.partition("://")
    if not sep or scheme.split("+", 1)[0].lower() not in ("postgres", "postgresql"):
        raise click.ClickException("The backup URL must be a postgresql:// URL")
    try:
        parts = urlsplit("postgresql://" + rest)
        port = parts.port or 5432
    except ValueError as exc:
        raise click.ClickException("The backup URL is not a valid URL") from exc
    host = parts.hostname
    if not host:
        raise click.ClickException("The backup URL has no host")
    if host.endswith(".railway.internal"):
        raise click.ClickException(f"{host} is Railway's private network; use the public URL (DATABASE_PUBLIC_URL)")
    return DumpTarget(
        host=host,
        port=port,
        user=unquote(parts.username) if parts.username else None,
        password=unquote(parts.password) if parts.password else None,
        dbname=unquote(parts.path.lstrip("/")) or None,
        sslmode=parse_qs(parts.query).get("sslmode", [None])[0],
    )


def _is_inside(path: Path, root: Path) -> bool:
    path_s, root_s = os.path.normcase(str(path)), os.path.normcase(str(root))
    try:
        return os.path.commonpath([path_s, root_s]) == root_s
    except ValueError:  # different drives on Windows
        return False


def resolve_out_dir(out_dir: Path) -> Path:
    """The backup folder; refused inside the repo so real data can never be committed."""
    resolved = out_dir.expanduser().resolve()
    if _is_inside(resolved, REPO_ROOT.resolve()):
        raise click.ClickException(f"{resolved} is inside the repository; choose a folder outside it")
    return resolved


def backup_filename(now: datetime) -> str:
    return f"barneloggen-{now.astimezone(UTC):%Y%m%dT%H%M%SZ}.dump"


def parse_pg_dump_major(version_output: str) -> int | None:
    match = re.search(r"(\d+)", version_output)
    return int(match.group(1)) if match else None


def _local_pg_dump() -> str | None:
    """A local pg_dump of major version 18 or newer, else None."""
    path = shutil.which("pg_dump")
    if not path:
        return None
    try:
        result = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=20, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    major = parse_pg_dump_major(result.stdout) if result.returncode == 0 else None
    return path if major is not None and major >= MIN_PG_DUMP_MAJOR else None


def _running_docker() -> str | None:
    """A docker CLI whose daemon answers, else None."""
    path = shutil.which("docker")
    if not path:
        return None
    try:
        result = subprocess.run(
            [path, "info", "--format", "{{.ServerVersion}}"], capture_output=True, text=True, timeout=30, check=False
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return path if result.returncode == 0 else None


def dump_command(target: DumpTarget) -> tuple[list[str], dict[str, str]]:
    """argv and PG* variables for pg_dump: a local pg_dump >= 18, else the postgres:18 image."""
    local = _local_pg_dump()
    if local:
        return [local, *PG_DUMP_ARGS], target.pg_env()
    docker = _running_docker()
    if docker:
        host = "host.docker.internal" if target.host in LOCAL_HOSTS else target.host
        pg_env = target.pg_env(host=host)
        argv = [docker, "run", "--rm"]
        if host != target.host:
            argv += ["--add-host", "host.docker.internal:host-gateway"]
        for name in pg_env:
            argv += ["-e", name]  # docker copies the value from its own environment, never from argv
        return [*argv, PG_DUMP_IMAGE, "pg_dump", *PG_DUMP_ARGS], pg_env
    raise click.ClickException(
        f"Needs pg_dump {MIN_PG_DUMP_MAJOR} or newer (the PostgreSQL {MIN_PG_DUMP_MAJOR} client tools), "
        f"or a running Docker to use the {PG_DUMP_IMAGE} image"
    )


def _child_env(pg_env: dict[str, str]) -> dict[str, str]:
    """The shell environment minus every PG* variable, plus the target's: both tools connect the same way."""
    return {**{k: v for k, v in os.environ.items() if not k.upper().startswith("PG")}, **pg_env}


def run_backup(target: DumpTarget, out_dir: Path, now: datetime | None = None) -> Path:
    """Dump into ``<name>.partial``; rename only when pg_dump succeeded and wrote a custom-format file."""
    argv, pg_env = dump_command(target)
    final = out_dir / backup_filename(now or datetime.now(UTC))
    partial = final.with_name(final.name + ".partial")
    tool = "docker" if PG_DUMP_IMAGE in argv else "pg_dump"
    created = False
    try:
        out_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        if final.exists():
            raise click.ClickException(f"{final} already exists; run the backup again in a second")
        click.echo(f"Dumping {target.host}/{target.dbname or ''} with {tool} ...")
        fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
        created = True
        with os.fdopen(fd, "wb") as fh:
            result = subprocess.run(argv, stdout=fh, stderr=subprocess.PIPE, env=_child_env(pg_env), check=False)
        with partial.open("rb") as fh:
            head = fh.read(len(DUMP_MAGIC))
        if result.returncode != 0 or head != DUMP_MAGIC:
            stderr = (result.stderr or b"").decode("utf-8", errors="replace").strip()
            reason = f"exit code {result.returncode}" if result.returncode != 0 else "no dump was written"
            raise click.ClickException(f"pg_dump failed ({reason})" + (f":\n{stderr}" if stderr else ""))
        partial.replace(final)
        created = False
    except OSError as exc:
        raise click.ClickException(f"pg_dump could not run: {exc}") from exc
    finally:  # also on Ctrl+C mid-dump: never leave a half file behind
        if created:
            partial.unlink(missing_ok=True)
    return final


@cli.command()
@click.option(
    "--database-url",
    envvar="DATABASE_PUBLIC_URL",
    show_envvar=True,
    default=None,
    help="Public Postgres URL. Read from the shell only, never from .env.",
)
@click.option(
    "--out-dir",
    type=click.Path(file_okay=False, path_type=Path),
    default=DEFAULT_BACKUP_DIR,
    show_default=True,
    help="Folder for the dump; must be outside the repository.",
)
def backup(database_url: str | None, out_dir: Path) -> None:
    """pg_dump the database into a timestamped file outside the repo (AD-28)."""
    target = parse_backup_url(database_url)
    folder = resolve_out_dir(out_dir)
    path = run_backup(target, folder)
    click.echo(f"Wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    cli()
