"""Ilova uchun statistika API (signallar sahifasidagi kun/hafta/oy bloki shu yerdan o'qiydi)."""
from __future__ import annotations

from fastapi import APIRouter

from ..db import Session
from .service import all_stats

router = APIRouter()


@router.get("/api/signals/stats")
def signals_stats():
    with Session() as s:
        return all_stats(s)
