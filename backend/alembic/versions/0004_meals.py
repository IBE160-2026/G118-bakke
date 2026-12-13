"""meals: meal entries, the food catalog and meal items

Revision ID: 0004_meals
Revises: 0003_sleep_entries
Create Date: 2026-12-13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_meals"
down_revision: str | None = "0003_sleep_entries"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "meal_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("child_id", sa.Uuid(), sa.ForeignKey("children.id", ondelete="CASCADE"), nullable=False),
        sa.Column("meal_type", sa.String(16), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("side", sa.String(8), nullable=True),
        sa.Column("amount_ml", sa.Integer(), nullable=True),
        sa.Column("bottle_subtype", sa.String(32), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("clock_timestamp()")
        ),
        sa.CheckConstraint("meal_type IN ('breastfeeding', 'bottle', 'solids')", name="ck_meal_entries_meal_type"),
        sa.CheckConstraint(
            "meal_type <> 'breastfeeding' OR ("
            "ended_at IS NOT NULL AND ended_at > started_at"
            " AND (side IS NULL OR side IN ('left', 'right', 'both'))"
            " AND amount_ml IS NULL AND bottle_subtype IS NULL)",
            name="ck_meal_entries_breastfeeding",
        ),
        sa.CheckConstraint(
            "meal_type <> 'bottle' OR ("
            "amount_ml IS NOT NULL AND amount_ml > 0"
            " AND bottle_subtype IS NOT NULL AND bottle_subtype IN ('expressed_breast_milk', 'formula')"
            " AND ended_at IS NULL AND side IS NULL)",
            name="ck_meal_entries_bottle",
        ),
        sa.CheckConstraint(
            "meal_type <> 'solids' OR ("
            "ended_at IS NULL AND side IS NULL AND amount_ml IS NULL AND bottle_subtype IS NULL)",
            name="ck_meal_entries_solids",
        ),
    )
    op.create_index("ix_meal_entries_child_id_started_at", "meal_entries", ["child_id", "started_at"])

    op.create_table(
        "foods",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("normalized_name", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("clock_timestamp()")
        ),
        sa.UniqueConstraint("user_id", "normalized_name", name="uq_foods_user_id_normalized_name"),
    )

    op.create_table(
        "meal_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "meal_entry_id", sa.Uuid(), sa.ForeignKey("meal_entries.id", ondelete="CASCADE"), nullable=False
        ),
        # No cascade: a food outlives its items and goes only with its user (or a demo reset).
        # Deferred, because deleting a user removes foods and (via children) items in one
        # statement, and the immediate check would fire before the items' cascade has run.
        sa.Column(
            "food_id",
            sa.Uuid(),
            sa.ForeignKey("foods.id", deferrable=True, initially="DEFERRED"),
            nullable=False,
        ),
        sa.Column("amount", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(8), nullable=True),
        sa.CheckConstraint("amount IS NULL OR amount > 0", name="ck_meal_items_amount"),
        sa.CheckConstraint(
            "unit IS NULL OR unit IN ('ml', 'g', 'dl', 'ss', 'ts', 'stk')", name="ck_meal_items_unit"
        ),
    )
    op.create_index("ix_meal_items_meal_entry_id", "meal_items", ["meal_entry_id"])
    op.create_index("ix_meal_items_food_id", "meal_items", ["food_id"])


def downgrade() -> None:
    op.drop_table("meal_items")
    op.drop_table("foods")
    op.drop_table("meal_entries")
