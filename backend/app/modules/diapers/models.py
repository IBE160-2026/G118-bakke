import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class DiaperEntry(Base):
    """One diaper change of one child (Epic 7). ``changed_at`` is an instant; there is no end.

    Colour and consistency are NULL for a wet diaper (``ck_diaper_entries_wet_has_no_details``,
    migration 0005).
    """

    __tablename__ = "diaper_entries"
    __table_args__ = (
        Index("ix_diaper_entries_child_id_changed_at", "child_id", "changed_at"),
        CheckConstraint("kind IN ('wet', 'dirty', 'both')", name="ck_diaper_entries_kind"),
        CheckConstraint(
            "colour IS NULL OR colour IN ('yellow', 'brown', 'green', 'black', 'other')",
            name="ck_diaper_entries_colour",
        ),
        CheckConstraint(
            "consistency IS NULL OR consistency IN ('runny', 'soft', 'firm')", name="ck_diaper_entries_consistency"
        ),
        CheckConstraint(
            "kind <> 'wet' OR (colour IS NULL AND consistency IS NULL)", name="ck_diaper_entries_wet_has_no_details"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    child_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    kind: Mapped[str] = mapped_column(String(8))
    colour: Mapped[str | None] = mapped_column(String(8))
    consistency: Mapped[str | None] = mapped_column(String(8))
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("clock_timestamp()"))
