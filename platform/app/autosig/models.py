"""Avto-signal jadvallari. Yangi jadvallar: init_db (create_all) ularni o'zi yaratadi, eski jadvallar o'zgarmaydi."""
from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..db import Base


class SignalPost(Base):
    """Signal Telegram kanalga qanday chiqarilgani: xabar ID (javoblar shu xabar ostiga), yuborilgan TP soni, yopilish."""
    __tablename__ = "signal_posts"
    signal_id: Mapped[int] = mapped_column(ForeignKey("signals.id"), primary_key=True)
    msg_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)   # None = kanalga chiqarilmagan (eski signal)
    tp_posted: Mapped[int] = mapped_column(Integer, default=0)
    closed_posted: Mapped[bool] = mapped_column(Boolean, default=False)
    auto: Mapped[bool] = mapped_column(Boolean, default=False)


class AutoState(Base):
    """Kalit-qiymat: oxirgi kunlik hisobot sanasi va h.k."""
    __tablename__ = "autosig_state"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
