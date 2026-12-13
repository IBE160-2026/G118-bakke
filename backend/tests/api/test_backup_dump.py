"""A real `cli backup` of TEST_DATABASE_URL (read-only), with a local pg_dump >= 18 or the postgres:18 image."""

import pytest
from click.testing import CliRunner

from app.cli import _local_pg_dump, _running_docker, cli


def test_backup_dumps_the_test_database(migrated_test_db, tmp_path):
    # Probed here, not at collection, so other test runs never wait on docker info.
    if _local_pg_dump() is None and _running_docker() is None:
        pytest.skip("needs pg_dump 18+ or a running Docker")
    out_dir = tmp_path / "backups"
    result = CliRunner().invoke(cli, ["backup", "--out-dir", str(out_dir)], env={"DATABASE_PUBLIC_URL": migrated_test_db})
    assert result.exit_code == 0, result.output
    [dump] = list(out_dir.iterdir())
    assert dump.suffix == ".dump" and dump.read_bytes().startswith(b"PGDMP")
    assert dump.stat().st_size > 1000  # holds the schema, not just a header
