import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.modules.meals.domain import NAME_MAX


class MealEntry(Base):
    """One meal of one child (AD-10). ``started_at`` is always the start.

    Breastfeeding stores its end (``ended_at``); bottle stores ``amount_ml`` and
    ``bottle_subtype``; solids stores its foods as ``meal_items``. One CHECK per type keeps
    the other type's columns empty (migration 0004).
    """

    __tablename__ = "meal_entries"
    __table_args__ = (
        Index("ix_meal_entries_child_id_started_at", "child_id", "started_at"),
        CheckConstraint("meal_type IN ('breastfeeding', 'bottle', 'solids')", name="ck_meal_entries_meal_type"),
        CheckConstraint(
            "meal_type <> 'breastfeeding' OR ("
            "ended_at IS NOT NULL AND ended_at > started_at"
            " AND (side IS NULL OR side IN ('left', 'right', 'both'))"
            " AND amount_ml IS NULL AND bottle_subtype IS NULL)",
            name="ck_meal_entries_breastfeeding",
        ),
        CheckConstraint(
            "meal_type <> 'bottle' OR ("
            "amount_ml IS NOT NULL AND amount_ml > 0"
            " AND bottle_subtype IS NOT NULL AND bottle_subtype IN ('expressed_breast_milk', 'formula')"
            " AND ended_at IS NULL AND side IS NULL)",
            name="ck_meal_entries_bottle",
        ),
        CheckConstraint(
            "meal_type <> 'solids' OR ("
            "ended_at IS NULL AND side IS NULL AND amount_ml IS NULL AND bottle_subtype IS NULL)",
            name="ck_meal_entries_solids",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    child_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"))
    meal_type: Mapped[str] = mapped_column(String(16))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    side: Mapped[str | None] = mapped_column(String(8))
    amount_ml: Mapped[int | None] = mapped_column(Integer)
    bottle_subtype: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("clock_timestamp()"))


class Food(Base):
    """One entry of a user's Food Catalog (AD-11), keyed by ``normalize_name()``.

    Catalog stats (first logged, times logged, "Ny") are derived per child at read time,
    never stored here.
    """

    __tablename__ = "foods"
    __table_args__ = (UniqueConstraint("user_id", "normalized_name", name="uq_foods_user_id_normalized_name"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(NAME_MAX))
    normalized_name: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("clock_timestamp()"))


class MealItem(Base):
    """One food in one solids meal. Deleting the meal deletes its items; the food stays."""

    __tablename__ = "meal_items"
    __table_args__ = (
        Index("ix_meal_items_meal_entry_id", "meal_entry_id"),
        Index("ix_meal_items_food_id", "food_id"),
        CheckConstraint("amount IS NULL OR amount > 0", name="ck_meal_items_amount"),
        CheckConstraint("unit IS NULL OR unit IN ('ml', 'g', 'dl', 'ss', 'ts', 'stk')", name="ck_meal_items_unit"),
    )

    # uuid7 (time-ordered) at insert, so ordering by id keeps the order the items were sent in.
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid7)
    meal_entry_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("meal_entries.id", ondelete="CASCADE"))
    # Deferred: a user delete removes foods and (via children) items in one statement (migration 0004).
    food_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("foods.id", deferrable=True, initially="DEFERRED"))
    amount: Mapped[float | None] = mapped_column(Float)
    unit: Mapped[str | None] = mapped_column(String(8))
