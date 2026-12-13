import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

NAME_MAX = 100
NICKNAME_MAX = 100
COMMENT_MAX = 1000


class Child(Base):
    """A child owned by one user (AD-5). No photo in Tier 1 (AD-21 retired)."""

    __tablename__ = "children"
    __table_args__ = (Index("ix_children_user_id_created_at", "user_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(NAME_MAX))
    birth_date: Mapped[date] = mapped_column(Date)
    nickname: Mapped[str | None] = mapped_column(String(NICKNAME_MAX))
    comment: Mapped[str | None] = mapped_column(String(COMMENT_MAX))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("clock_timestamp()"))
