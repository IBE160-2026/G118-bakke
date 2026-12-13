"""sleep entries

Revision ID: 0003_sleep_entries
Revises: 0002_children
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_sleep_entries"
down_revision: str | None = "0002_children"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # btree_gist lets one GiST exclusion constraint compare child_id (=) and the interval (&&).
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.create_table(
        "sleep_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("child_id", sa.Uuid(), sa.ForeignKey("children.id", ondelete="CASCADE"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("quality", sa.String(16), nullable=False, server_default="not_rated"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("clock_timestamp()")
        ),
        sa.CheckConstraint("quality IN ('calm', 'restless', 'not_rated')", name="ck_sleep_entries_quality"),
        sa.CheckConstraint("ended_at IS NULL OR ended_at > started_at", name="ck_sleep_entries_end_after_start"),
    )
    op.create_index("ix_sleep_entries_child_id_started_at", "sleep_entries", ["child_id", "started_at"])
    # AD-8 race backstop: half-open intervals, an open sleep runs to +infinity.
    op.execute(
        "ALTER TABLE sleep_entries ADD CONSTRAINT ex_sleep_entries_no_overlap "
        "EXCLUDE USING gist (child_id WITH =, "
        "tstzrange(started_at, coalesce(ended_at, 'infinity'), '[)') WITH &&)"
    )


def downgrade() -> None:
    # The btree_gist extension stays: other objects in the database may use it.
    op.drop_table("sleep_entries")
