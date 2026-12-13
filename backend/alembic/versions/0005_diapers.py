"""diapers: diaper entries (Epic 7)

Revision ID: 0005_diapers
Revises: 0004_meals
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_diapers"
down_revision: str | None = "0004_meals"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "diaper_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("child_id", sa.Uuid(), sa.ForeignKey("children.id", ondelete="CASCADE"), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("colour", sa.String(8), nullable=True),
        sa.Column("consistency", sa.String(8), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("clock_timestamp()")
        ),
        sa.CheckConstraint("kind IN ('wet', 'dirty', 'both')", name="ck_diaper_entries_kind"),
        sa.CheckConstraint(
            "colour IS NULL OR colour IN ('yellow', 'brown', 'green', 'black', 'other')",
            name="ck_diaper_entries_colour",
        ),
        sa.CheckConstraint(
            "consistency IS NULL OR consistency IN ('runny', 'soft', 'firm')", name="ck_diaper_entries_consistency"
        ),
        sa.CheckConstraint(
            "kind <> 'wet' OR (colour IS NULL AND consistency IS NULL)", name="ck_diaper_entries_wet_has_no_details"
        ),
    )
    op.create_index("ix_diaper_entries_child_id_changed_at", "diaper_entries", ["child_id", "changed_at"])


def downgrade() -> None:
    op.drop_table("diaper_entries")
