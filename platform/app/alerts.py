"""Narx ogohlantirishlari: har ALERT_SECONDS da Binance Futures mark narxlari tekshiriladi, yetgan ogohlantirish
foydalanuvchining Telegram'iga bir marta yuboriladi va «bajarildi» deb belgilanadi."""
from __future__ import annotations

import logging
import os
import threading

from sqlalchemy import select

from .db import PriceAlert, Session, User, now

log = logging.getLogger("alerts")
ALERT_SECONDS = float(os.environ.get("ALERT_SECONDS", "10"))
MAX_ACTIVE = 20


def fmt(x: float) -> str:
    return f"{x:.8g}"


def message(a: PriceAlert, price: float) -> str:
    base = a.symbol.removesuffix("USDT")
    arrow = "📈" if a.above else "📉"
    word = "yuqoriga chiqdi" if a.above else "pastga tushdi"
    return f"🔔 Narx ogohlantirishi\n{arrow} ${base} {fmt(a.price)} dan {word}\nHozirgi narx: {fmt(price)}"


def check(prices: dict[str, float], send=None) -> int:
    """Yetgan ogohlantirishlarni yuboradi; nechtasi bajarilganini qaytaradi."""
    from . import auth as au
    send = send or au.send_many
    done = 0
    with Session() as s:
        for a in s.scalars(select(PriceAlert).where(PriceAlert.fired.is_(None))):
            p = prices.get(a.symbol)
            if p is None or not ((a.above and p >= a.price) or (not a.above and p <= a.price)):
                continue
            a.fired, a.fired_price = now(), p
            u = s.get(User, a.user_id)
            if u and u.telegram_id:
                send([u.telegram_id], message(a, p))
            done += 1
        s.commit()
    return done


def _loop(stop: threading.Event) -> None:
    from . import engine as eng
    while not stop.wait(ALERT_SECONDS):
        try:
            with Session() as s:
                if s.scalar(select(PriceAlert.id).where(PriceAlert.fired.is_(None)).limit(1)) is None:
                    continue
            check(eng.public.all_mark_prices())
        except Exception:  # kuzatuv to'xtab qolmasin
            log.exception("alerts tick xato")


def start() -> threading.Event:
    stop = threading.Event()
    threading.Thread(target=_loop, args=(stop,), daemon=True, name="alerts").start()
    return stop
