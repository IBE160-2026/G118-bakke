"""children

Revision ID: 0002_children
Revises: 0001_users
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_children"
down_revision: str | None = "0001_users"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # No photo column: AD-21 is retired, Tier 1 has no child photo.
    op.create_table(
        "children",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("birth_date", sa.Date(), nullable=False),
        sa.Column("nickname", sa.String(100), nullable=True),
        sa.Column("comment", sa.String(1000), nullable=True),
        # clock_timestamp(), not now(): two children made in one transaction still get an order.
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("clock_timestamp()")
        ),
    )
    op.create_index("ix_children_user_id_created_at", "children", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_children_user_id_created_at", table_name="children")
    op.drop_table("children")
