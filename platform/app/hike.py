"""Narx oshishi e'loni (egasi buyrug'i, 2026-12-11): 25-dekabrdan Premium narxi 2 barobar.
Bot foydalanuvchilariga ikki marta: darhol va oxirgi kun (24-dekabr). Har biri bir marta, faqat 10:00–21:00 (Toshkent).
O'chirish: HIKE_BROADCAST=0."""
from __future__ import annotations

import logging
import os
import threading

from sqlalchemy import select

from . import auth as au
from . import billing as bl
from .autosig.models import AutoState
from .db import Session, User

log = logging.getLogger("apex.hike")
DAY = 86_400_000


def _left(ms: int) -> str:
    d, h = ms // DAY, (ms % DAY) // 3_600_000
    return f"{d} kun {h} soat" if d else f"{h} soat"


def _prices(at: int) -> str:
    rows = []
    for pid, p in bl.PLANS.items():
        rows.append(f"{'🔥' if pid == 'month' else '▫️'} {p['label']} — ${bl.price_usd(pid):g} → ${bl.price_usd(pid, at):g}")
    return "\n".join(rows)


def messages(now: int) -> list[tuple[str, int, int, str]]:
    at = bl.hike_at()
    return [
        ("hike-announce-2026-12", 0, at - DAY,
         f"📢 Muhim e'lon: 25-dekabrdan ApexTrader Premium narxi 2 barobar oshadi!\n\nHozirgi narxda obuna bo'lib ulgurib qoling 👇\n\n"
         f"{_prices(at)}\n\n⌛ Qoldi: {_left(at - now)}\n\nObuna bo'lganlar uchun narx muddati tugaguncha o'zgarmaydi."),
        ("hike-lastday-2026-12", at - DAY, at,
         f"⏰ Oxirgi kun! Ertadan ApexTrader Premium narxi 2 barobar oshadi.\n\n{_prices(at)}\n\n⌛ Qoldi: {_left(at - now)}"),
    ]


def step(now: int | None = None) -> int:
    if os.environ.get("HIKE_BROADCAST", "1") == "0" or bl.hike_factor() == 1:
        return 0
    now = now or bl.now_ms()
    hour = ((now // 3_600_000) + 5) % 24
    if not 10 <= hour < 21:
        return 0
    for key, start, end, text in messages(now):
        if not start <= now < end:
            continue
        with Session() as s:
            if s.get(AutoState, key):
                continue
            s.add(AutoState(key=key, value=str(now)))
            ids = [u for u in s.scalars(select(User.telegram_id).where(User.telegram_id.is_not(None)))]
            s.commit()
        au.send_many(ids, text)
        log.info("Narx e'loni %s: %d ta foydalanuvchi", key, len(ids))
        return len(ids)
    return 0


def start() -> threading.Event:
    stop = threading.Event()

    def loop():
        if stop.wait(120):
            return
        while True:
            try:
                step()
            except Exception:  # noqa: BLE001
                log.exception("hike xato")
            if stop.wait(600):
                return

    threading.Thread(target=loop, daemon=True, name="hike").start()
    return stop
