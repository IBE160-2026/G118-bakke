"""`cli backup` (AD-28) with pg_dump/docker faked, `start --host`, and the railway.toml files (AR29)."""

import re
import subprocess
import tomllib
from datetime import UTC, datetime

import click
import pytest
from click.testing import CliRunner

from app import cli as cli_module
from app.cli import REPO_ROOT, backup_filename, cli, parse_backup_url, parse_pg_dump_major, run_backup

PUBLIC_URL = "postgresql://u:hemmelig%2Fpass@x.proxy.rlwy.net:123/railway"
PASSWORD = "hemmelig/pass"


class FakeTools:
    """Stands in for shutil.which and subprocess.run; records every argv and env."""

    def __init__(self, pg_dump_version: str | None = "pg_dump (PostgreSQL) 18.1", docker: bool = True):
        self.pg_dump_version = pg_dump_version
        self.docker = docker
        self.dump_output = b"PGDMP\x01\x10fake"
        self.dump_returncode = 0
        self.dump_stderr = b""
        self.dump_raises: BaseException | None = None
        self.docker_info_returncode = 0
        self.calls: list[tuple[list[str], dict | None]] = []

    def which(self, name: str) -> str | None:
        if name == "pg_dump":
            return "/usr/bin/pg_dump" if self.pg_dump_version is not None else None
        if name == "docker":
            return "/usr/bin/docker" if self.docker else None
        return None

    def run(self, argv, *, stdout=None, env=None, **kwargs):
        self.calls.append((list(argv), env))
        if argv[1:] == ["--version"]:
            return subprocess.CompletedProcess(argv, 0, stdout=self.pg_dump_version or "", stderr="")
        if argv[1] == "info":
            return subprocess.CompletedProcess(argv, self.docker_info_returncode, stdout="29.0.0\n", stderr="")
        stdout.write(self.dump_output)
        if self.dump_raises is not None:
            raise self.dump_raises
        return subprocess.CompletedProcess(argv, self.dump_returncode, stdout=None, stderr=self.dump_stderr)

    @property
    def dump_calls(self):
        return [(argv, env) for argv, env in self.calls if argv[1:] != ["--version"] and argv[1] != "info"]


@pytest.fixture
def tools(monkeypatch) -> FakeTools:
    fake = FakeTools()
    monkeypatch.setattr(cli_module.shutil, "which", fake.which)
    monkeypatch.setattr(cli_module.subprocess, "run", fake.run)
    monkeypatch.delenv("DATABASE_PUBLIC_URL", raising=False)
    return fake


def _backup(out_dir, url: str | None = PUBLIC_URL, *extra: str):
    env = {"DATABASE_PUBLIC_URL": url} if url is not None else {}
    return CliRunner().invoke(cli, ["backup", "--out-dir", str(out_dir), *extra], env=env)


def test_happy_path_writes_a_timestamped_dump_and_keeps_the_password_out_of_argv(tools, tmp_path):
    result = _backup(tmp_path / "backups")
    assert result.exit_code == 0, result.output
    files = list((tmp_path / "backups").iterdir())
    assert len(files) == 1 and re.fullmatch(r"barneloggen-\d{8}T\d{6}Z\.dump", files[0].name)
    assert files[0].read_bytes().startswith(b"PGDMP")
    assert str(files[0]) in result.output and "bytes" in result.output
    [(argv, env)] = tools.dump_calls
    assert argv[0] == "/usr/bin/pg_dump" and "--format=custom" in argv
    assert not any(PASSWORD in arg or "hemmelig" in arg for arg in argv)
    assert env["PGPASSWORD"] == PASSWORD
    assert (env["PGHOST"], env["PGPORT"], env["PGUSER"], env["PGDATABASE"]) == ("x.proxy.rlwy.net", "123", "u", "railway")


def test_database_url_option_works_without_the_variable(tools, tmp_path):
    result = CliRunner().invoke(cli, ["backup", "--out-dir", str(tmp_path), "--database-url", PUBLIC_URL], env={})
    assert result.exit_code == 0, result.output


@pytest.mark.parametrize("url", [None, "", "   "])
def test_missing_url_names_the_variable(tools, tmp_path, url):
    result = _backup(tmp_path, url)
    assert result.exit_code != 0 and "DATABASE_PUBLIC_URL" in result.output
    assert tools.calls == []


def test_private_railway_url_is_refused(tools, tmp_path):
    result = _backup(tmp_path, "postgresql://u:p@postgres.railway.internal:5432/railway")
    assert result.exit_code != 0 and "public URL" in result.output
    assert tools.calls == [] and not any(tmp_path.iterdir())


@pytest.mark.parametrize("url", ["mysql://u:p@h:3306/d", "u:p@h/d", "http://h/d"])
def test_wrong_scheme_is_refused(tools, tmp_path, url):
    result = _backup(tmp_path, url)
    assert result.exit_code != 0 and "postgresql://" in result.output
    assert tools.calls == []


@pytest.mark.parametrize(
    "url", ["postgresql+asyncpg://u:p@h:5433/d", "postgres://u:p@h:5433/d", "postgresql://u:p@h:5433/d"]
)
def test_driver_suffix_is_dropped(url):
    target = parse_backup_url(url)
    assert (target.host, target.port, target.user, target.password, target.dbname) == ("h", 5433, "u", "p", "d")


def test_url_defaults_and_sslmode():
    target = parse_backup_url("postgresql://u@h/d?sslmode=require")
    assert target.port == 5432 and target.password is None and target.pg_env()["PGSSLMODE"] == "require"
    assert "PGPASSWORD" not in target.pg_env()


@pytest.mark.parametrize("sub", [".", "backend", "backend/nested/backups"])
def test_out_dir_inside_the_repo_is_refused_before_dumping(tools, sub):
    result = _backup(REPO_ROOT / sub)
    assert result.exit_code != 0 and "inside the repository" in result.output
    assert tools.calls == []
    assert not (REPO_ROOT / "backend" / "nested").exists()


@pytest.mark.parametrize("version", ["pg_dump (PostgreSQL) 17.6", None])
def test_old_or_missing_pg_dump_falls_back_to_docker(tools, tmp_path, version):
    tools.pg_dump_version = version
    result = _backup(tmp_path, "postgresql://u:p4ss@localhost:5432/d")
    assert result.exit_code == 0, result.output
    [(argv, env)] = tools.dump_calls
    assert argv[:3] == ["/usr/bin/docker", "run", "--rm"]
    assert "postgres:18" in argv and argv[argv.index("postgres:18") + 1] == "pg_dump"
    assert ["-e", "PGPASSWORD"] == argv[argv.index("PGPASSWORD") - 1 : argv.index("PGPASSWORD") + 1]
    assert not any("p4ss" in arg for arg in argv)
    assert env["PGHOST"] == "host.docker.internal" and env["PGPASSWORD"] == "p4ss"
    assert "host.docker.internal:host-gateway" in argv


def test_docker_keeps_a_remote_host(tools, tmp_path):
    tools.pg_dump_version = None
    assert _backup(tmp_path).exit_code == 0
    [(argv, env)] = tools.dump_calls
    assert env["PGHOST"] == "x.proxy.rlwy.net" and "--add-host" not in argv


def test_neither_tool_is_refused_with_an_install_hint(tools, tmp_path):
    tools.pg_dump_version, tools.docker = "pg_dump (PostgreSQL) 16.2", False
    result = _backup(tmp_path)
    assert result.exit_code != 0 and "pg_dump 18" in result.output and "Docker" in result.output
    assert tools.dump_calls == [] and not any(tmp_path.iterdir())


def test_failed_dump_removes_the_partial_and_shows_stderr(tools, tmp_path):
    tools.dump_returncode, tools.dump_stderr = 1, b"pg_dump: error: connection refused"
    result = _backup(tmp_path)
    assert result.exit_code != 0 and "connection refused" in result.output and "exit code 1" in result.output
    assert not any(tmp_path.iterdir())


def test_empty_dump_is_a_failure(tools, tmp_path):
    tools.dump_output = b""
    result = _backup(tmp_path)
    assert result.exit_code != 0 and "no dump was written" in result.output
    assert not any(tmp_path.iterdir())


def test_ctrl_c_mid_dump_leaves_no_partial_and_propagates(tools, tmp_path):
    tools.dump_raises = KeyboardInterrupt()
    with pytest.raises(KeyboardInterrupt):
        run_backup(parse_backup_url(PUBLIC_URL), tmp_path)
    assert not list(tmp_path.glob("*.partial")) and not any(tmp_path.iterdir())


def test_pg_dump_that_cannot_start_is_reported(tools, tmp_path):
    tools.dump_raises = OSError("exec format error")
    result = _backup(tmp_path)
    assert result.exit_code != 0 and "pg_dump could not run" in result.output
    assert not list(tmp_path.glob("*.partial"))


def test_docker_without_a_running_daemon_counts_as_missing(tools, tmp_path):
    tools.pg_dump_version, tools.docker_info_returncode = None, 1
    result = _backup(tmp_path)
    assert result.exit_code != 0 and "pg_dump 18" in result.output and "Docker" in result.output
    assert tools.dump_calls == []


def test_shell_pg_variables_do_not_leak_into_the_dump(tools, tmp_path, monkeypatch):
    monkeypatch.setenv("PGDATABASE", "annen")
    monkeypatch.setenv("PGPASSWORD", "skall-passord")
    monkeypatch.setenv("PGSERVICE", "noe")
    assert _backup(tmp_path, "postgresql://u@h:5432/d").exit_code == 0
    [(_, env)] = tools.dump_calls
    assert env["PGDATABASE"] == "d" and "PGPASSWORD" not in env and "PGSERVICE" not in env


def test_child_env_has_a_connect_timeout(tools, tmp_path):
    result = _backup(tmp_path)
    assert result.exit_code == 0 and "Dumping x.proxy.rlwy.net/railway with pg_dump" in result.output
    [(_, env)] = tools.dump_calls
    assert env["PGCONNECT_TIMEOUT"] == "30"


def test_docker_forwards_the_connect_timeout(tools, tmp_path):
    tools.pg_dump_version = None
    assert _backup(tmp_path).exit_code == 0
    [(argv, env)] = tools.dump_calls
    assert ["-e", "PGCONNECT_TIMEOUT"] == argv[argv.index("PGCONNECT_TIMEOUT") - 1 : argv.index("PGCONNECT_TIMEOUT") + 1]
    assert env["PGCONNECT_TIMEOUT"] == "30"


def test_an_existing_backup_with_the_same_timestamp_is_never_overwritten(tools, tmp_path):
    now = datetime(2026, 12, 13, 9, 5, 7, tzinfo=UTC)
    existing = tmp_path / backup_filename(now)
    existing.write_bytes(b"PGDMP old backup")
    with pytest.raises(click.ClickException, match="already exists"):
        run_backup(parse_backup_url(PUBLIC_URL), tmp_path, now)
    assert existing.read_bytes() == b"PGDMP old backup"
    assert tools.dump_calls == [] and not list(tmp_path.glob("*.partial"))


def test_backup_filename_is_utc():
    assert backup_filename(datetime(2026, 12, 13, 9, 5, 7, tzinfo=UTC)) == "barneloggen-20261213T090507Z.dump"


@pytest.mark.parametrize(
    ("text", "major"),
    [("pg_dump (PostgreSQL) 18.1", 18), ("pg_dump (PostgreSQL) 9.6.24", 9), ("pg_dump (PostgreSQL) 18beta1", 18), ("", None)],
)
def test_parse_pg_dump_major(text, major):
    assert parse_pg_dump_major(text) == major


@pytest.mark.parametrize(("args", "host", "port"), [(["--host", "127.0.0.1"], "127.0.0.1", 8000), (["--port", "9000"], "0.0.0.0", 9000), ([], "0.0.0.0", 8000)])
def test_start_host_and_port_reach_uvicorn(monkeypatch, args, host, port):
    from app.core.config import get_settings

    seen = {}
    monkeypatch.setattr(cli_module, "_prepare", lambda: None)
    monkeypatch.setattr(cli_module.uvicorn, "run", lambda app, **kw: seen.update(app=app, **kw))
    monkeypatch.setenv("HOST", "0.0.0.0")  # pin the settings defaults, whatever a local .env says
    monkeypatch.setenv("PORT", "8000")
    get_settings.cache_clear()
    try:
        result = CliRunner().invoke(cli, ["start", *args])
    finally:
        get_settings.cache_clear()
    assert result.exit_code == 0, result.output
    assert (seen["app"], seen["host"], seen["port"]) == ("app.main:app", host, port)


def test_start_on_ipv6_any_serves_one_dual_stack_socket(monkeypatch):
    from app.core.config import get_settings

    seen = {}

    class FakeServer:
        def __init__(self, config):
            seen["app"] = config.app

        def run(self, sockets):
            seen["sockets"] = sockets

    monkeypatch.setattr(cli_module, "_prepare", lambda: None)
    monkeypatch.setattr(cli_module.uvicorn, "Server", FakeServer)
    monkeypatch.setattr(cli_module, "dual_stack_socket", lambda port: f"socket:{port}")
    get_settings.cache_clear()
    try:
        result = CliRunner().invoke(cli, ["start", "--host", "::", "--port", "8123"])
    finally:
        get_settings.cache_clear()
    assert result.exit_code == 0, result.output
    assert seen == {"app": "app.main:app", "sockets": ["socket:8123"]}


def test_dual_stack_socket_accepts_ipv4_and_ipv6():
    import socket

    sock = cli_module.dual_stack_socket(0)
    try:
        port = sock.getsockname()[1]
        assert sock.getsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY) == 0
        for family, address in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
            with socket.socket(family, socket.SOCK_STREAM) as client:
                client.settimeout(5)
                client.connect((address, port))
                conn, _ = sock.accept()
                conn.close()
    finally:
        sock.close()


def _railway(service: str) -> dict:
    return tomllib.loads((REPO_ROOT / service / "railway.toml").read_text(encoding="utf-8"))


def test_backend_railway_toml_holds_the_ad28_values():
    cfg = _railway("backend")
    assert cfg["build"] == {"builder": "DOCKERFILE", "watchPatterns": ["/backend/**"]}
    assert cfg["deploy"]["startCommand"] == "python -m app.cli start --host ::"
    assert cfg["deploy"]["healthcheckPath"] == "/api/health"
    assert cfg["deploy"]["restartPolicyType"] == "ON_FAILURE"


def test_frontend_railway_toml_holds_the_ad28_values():
    cfg = _railway("frontend")
    assert cfg["build"] == {"builder": "DOCKERFILE", "watchPatterns": ["/frontend/**"]}
    assert "startCommand" not in cfg["deploy"]  # the Dockerfile CMD serves the standalone build
    assert cfg["deploy"]["healthcheckPath"] == "/api/health"
    assert cfg["deploy"]["restartPolicyType"] == "ON_FAILURE"
