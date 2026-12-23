"""Real savdo uchun huquqiy to'siqlar (xalqaro beta, 2026-12-23).

LIVE_TRADING_ENABLED=1 ning o'zi yetarli emas. Real pozitsiya ochilishi uchun hammasi kerak:
  1) TRADING_MODE «demo» bo'lmasligi (binance.Binance darajasidagi qulf);
  2) foydalanuvchi mamlakati LIVE_COUNTRIES ro'yxatida bo'lishi — ro'yxatni yurist tasdiqlaydi, standart holatda bo'sh;
  3) foydalanuvchi shartlarning joriy versiyasiga rozilik bergan bo'lishi.
Yopish va stop'ni ko'chirish cheklanmaydi: himoya amali hech qachon to'silmasin.
"""
from __future__ import annotations

import os

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse

from .db import Consent, Session, User, now

router = APIRouter(prefix="/api")
TERMS_VERSION = "2026-12-23-draft"

# Yurist ruxsat bersa ham ochilmaydigan boshlang'ich ro'yxat: sanksiyalar va chakana kripto-derivativ yopiq yoki
# alohida litsenziya talab qiladigan yurisdiksiyalar. Manba va sanalar: docs/JURISDICTIONS.md. To'liq emas.
BLOCKED = frozenset("US CA GB CU IR KP SY".split())


def _db():
    with Session() as s:
        yield s


def _env_set(name: str) -> set[str]:
    return {x.strip().upper() for x in os.environ.get(name, "").split(",") if x.strip()}


def country_ok(code: str) -> bool:
    code = (code or "").upper()
    return code in _env_set("LIVE_COUNTRIES") and code not in BLOCKED | _env_set("BLOCKED_COUNTRIES")


def refusal(s, user_id: int | None) -> str:
    """Bo'sh satr — mumkin; aks holda sababi."""
    if os.environ.get("LIVE_CONSENT_REQUIRED", "1") == "0":     # faqat avtomatik testlar uchun
        return ""
    c = s.get(Consent, user_id) if user_id else None
    if c is None or c.version != TERMS_VERSION:
        return "real savdo uchun mamlakat va shartlar tasdiqlanmagan"
    if not country_ok(c.country):
        return "real savdo mamlakatingizda ochilmagan"
    return ""


def deposits_open() -> bool:
    """Umumiy hisobga yangi pul qabul qilish. Yechib olish har doim ochiq."""
    return os.environ.get("WALLET_DEPOSITS_ENABLED", "1") == "1"


def _status(s, u: User) -> dict:
    from . import engine as eng
    from .binance import writes_allowed
    c, why = s.get(Consent, u.id), refusal(s, u.id)
    return {"version": TERMS_VERSION, "accepted": bool(c and c.version == TERMS_VERSION), "country": c.country if c else None,
            "eligible": not why, "reason": why or None, "live": eng.live_enabled() and writes_allowed() and not why}


@router.get("/consent")
def consent_get(request: Request, s=Depends(_db)):
    u = s.get(User, request.session.get("uid") or 0)
    return _status(s, u) if u else JSONResponse({"message": "Avval kiring"}, status_code=401)


@router.post("/consent")
def consent_set(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return JSONResponse({"message": "Avval kiring"}, status_code=401)
    country = str(b.get("country", "")).strip().upper()
    if len(country) != 2 or not country.isascii() or not country.isalpha():
        return JSONResponse({"message": "Mamlakatni tanlang"}, status_code=400)
    if b.get("accept") is not True or b.get("version") != TERMS_VERSION:
        return JSONResponse({"message": "Shartlarga rozilik bering"}, status_code=400)
    c = s.get(Consent, u.id) or Consent(user_id=u.id)
    c.country, c.version, c.at = country, TERMS_VERSION, now()
    s.add(c)
    s.commit()
    return _status(s, u)
