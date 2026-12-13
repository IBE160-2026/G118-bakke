import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.modules.sleep.domain import Quality


class SleepEntry(Base):
    """One sleep of one child (AD-8). ``ended_at`` is None while the sleep is open.

    The exclusion constraint ``ex_sleep_entries_no_overlap`` (btree_gist) lives in
    migration 0003; it is the race backstop behind ``domain.overlaps()``.
    """

    __tablename__ = "sleep_entries"
    __table_args__ = (
        Index("ix_sleep_entries_child_id_started_at", "child_id", "started_at"),
        CheckConstraint("quality IN ('calm', 'restless', 'not_rated')", name="ck_sleep_entries_quality"),
        CheckConstraint("ended_at IS NULL OR ended_at > started_at", name="ck_sleep_entries_end_after_start"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    child_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    quality: Mapped[str] = mapped_column(
        String(16), default=Quality.not_rated.value, server_default=Quality.not_rated.value
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("clock_timestamp()"))
