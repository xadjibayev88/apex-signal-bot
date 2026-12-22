"""Nusxa jurnali va hisob xabarlari. Har yozuv — haqiqatan bo'lgan hodisa; Binance xatolari sodda o'zbekchada tushuntiriladi."""
from __future__ import annotations

import re
import time

from sqlalchemy import delete, select

from .db import BotEvent, User

KINDS = ("open", "skip", "close", "tp", "error", "pause", "resume", "stop", "order")
TELL = ("open", "close", "tp", "error")          # Telegram'ga yuboriladiganlari («copy» yoqilgan bo'lsa)
ICON = {"open": "🟢", "close": "⚪️", "tp": "🎯", "error": "⚠️"}
KEEP_DAYS = 90
PREFS = {"copy": True, "liq": False}

# Binance kodi → nima bo'lgani va nima qilish kerakligi
HELP = {
    "-2015": "Binance kalitni qabul qilmadi: kalit o'chirilgan, Futures ruxsati yo'q yoki IP cheklovi to'sgan. Kalitni qayta ulang.",
    "-2014": "Kalit formati noto'g'ri. Binance'dan qayta nusxalab, yana ulang.",
    "-1022": "Secret Key mos kelmadi. Kalitni qayta ulang.",
    "-1021": "Binance bilan soat farqi chiqdi. Bir daqiqadan keyin qayta uriniladi.",
    "-1003": "Binance'ga so'rovlar ko'payib ketdi. Bir necha daqiqadan keyin o'z-o'zidan tiklanadi.",
    "429": "Binance'ga so'rovlar ko'payib ketdi. Bir necha daqiqadan keyin o'z-o'zidan tiklanadi.",
    "418": "Binance so'rovlarni vaqtincha to'xtatdi. Birozdan keyin o'z-o'zidan tiklanadi.",
    "-2019": "Bo'sh mablag' yetarli emas. Savdo hajmini kamaytiring yoki Futures hisobini to'ldiring.",
    "-2021": "Narx bu darajadan allaqachon o'tgan, buyurtma darhol ishlab ketardi. Boshqa narx tanlang.",
    "-2022": "Pozitsiya allaqachon yopilgan yoki kichraygan.",
    "-2027": "Bu yelkada pozitsiya hajmi Binance ruxsat berganidan katta. Yelka yoki hajmni kamaytiring.",
    "-2028": "Bu yelka uchun mablag' yetarli emas. Yelkani kamaytiring.",
    "-4164": "Savdo hajmi Binance minimal summasidan kichik. Har savdoga ajratilgan summani oshiring.",
    "-1111": "Miqdor yoki narx aniqligi juftlikka mos kelmadi.",
    "-4061": "Binance'da Hedge Mode yoqilgan. Futures sozlamalarida One-way Mode'ga o'tkazing.",
    "-4411": "Bu juftlik uchun Binance'da qo'shimcha shartnoma imzolanishi kerak.",
    "0": "Binance bu hududdan ulanishni rad etdi.",
    "451": "Binance bu hududdan ulanishni rad etdi.",
    "NET": "Binance javob bermadi. Birozdan keyin qayta tekshiring.",
    "BUSY": "So'rovlar ko'p, birozdan keyin yangilanadi.",
}


def explain(err) -> str:
    """Xatoni foydalanuvchi tushunadigan gapga aylantiradi; noma'lum kod o'z matni bilan qoladi."""
    text = str(err)
    if text.startswith("XAVF"):                 # himoyasiz pozitsiya haqidagi matn hech qachon almashtirilmaydi
        return text[:300]
    code = str(getattr(err, "code", "") or "")
    if not code:
        m = re.search(r"Binance xato (-?\w+)", text)
        code = m.group(1) if m else ""
    if code not in HELP:
        return text[:300]
    head = "" if getattr(err, "code", None) else text.split("Binance xato", 1)[0].rstrip(" (:")
    return (f"{head}. {HELP[code]}" if head else HELP[code])[:300]


def prefs(u: User) -> dict:
    return {**PREFS, **{k: bool(v) for k, v in (u.notify_set or {}).items() if k in PREFS}}


def add(s, user_id: int | None, kind: str, text: str, symbol: str = "") -> None:
    """Jurnalga yozadi (commit — chaqiruvchida) va kerak bo'lsa Telegram'ga xabar beradi."""
    if not user_id:
        return
    text = text.strip()[:300]
    s.add(BotEvent(user_id=user_id, kind=kind, symbol=symbol, text=text, at=int(time.time())))
    if kind not in TELL:
        return
    u = s.get(User, user_id)
    if u and u.telegram_id and prefs(u)["copy"]:
        from . import auth as au
        head = f"{ICON[kind]} {symbol.removesuffix('USDT')}: " if symbol else f"{ICON[kind]} "
        au.send_many([u.telegram_id], head + text)


def rows(s, user_id: int, limit: int = 60, before: int | None = None) -> list[dict]:
    q = select(BotEvent).where(BotEvent.user_id == user_id)
    if before:
        q = q.where(BotEvent.id < before)
    return [{"id": e.id, "kind": e.kind, "symbol": e.symbol, "text": e.text, "at": e.at * 1000}
            for e in s.scalars(q.order_by(BotEvent.id.desc()).limit(limit))]


def purge(s) -> None:
    s.execute(delete(BotEvent).where(BotEvent.at < int(time.time()) - KEEP_DAYS * 86_400))
