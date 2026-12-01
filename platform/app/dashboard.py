"""Admin dashboard: ApexTrader + Voila + Go Topic statistikasi bitta sahifada.

ApexTrader o'z bazasidan hisoblaydi; Voila va Go Topic'ning /api/stats/peer manzilidan Ed25519 bilan imzolangan
so'rov orqali oladi (maxfiy kalit faqat shu serverda — DASH_SIGN_KEY, ular faqat ochiq kalitni saqlaydi).
Hech qayerda email yoki telefon ko'rsatilmaydi: faqat ism, kirish usuli va vaqt.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from .db import ApiKey, Bot, Order, Session, Signal, Subscription, Trade, User, Visit, WalletTx

log = logging.getLogger("dashboard")
TZ = timezone(timedelta(hours=5))  # Toshkent
PEERS = {
    "voila": os.environ.get("DASH_VOILA_URL", "https://voila-fr.up.railway.app/api/stats/peer"),
    "gotopic": os.environ.get("DASH_GOTOPIC_URL", "https://gotopic.up.railway.app/api/stats/peer"),
}
_DEVICE = re.compile(r"^[A-Za-z0-9_-]{12,64}$")
_seen: dict[str, float] = {}


def _utc(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:  # SQLite vaqtni zonasiz qaytaradi
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _day(dt: datetime) -> str:
    return dt.astimezone(TZ).strftime("%Y-%m-%d")


def _day_start(now: datetime) -> datetime:
    local = now.astimezone(TZ)
    return local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)


# ------------------------------------------------------------------ tashriflar
def record_visit(device: str, user_id: int | None, src: str, now: datetime | None = None) -> bool:
    """Ilova ochilganda va har 2 daqiqada chaqiriladi. Bitta qurilma 60 soniyada bir martadan ko'p yozilmaydi."""
    if not _DEVICE.match(device or ""):
        return False
    src = src if src in ("web", "app", "tg") else "web"
    now = now or datetime.now(timezone.utc)
    key = f"{device}:{user_id or ''}"
    if time.monotonic() - _seen.get(key, -1e9) < 60:
        return True
    _seen[key] = time.monotonic()
    if len(_seen) > 50_000:
        _seen.clear()
    with Session.begin() as s:
        v = s.get(Visit, (_day(now), device))
        if v is None:
            s.add(Visit(day=_day(now), device=device, user_id=user_id, src=src, first_at=now, last_at=now))
        else:
            v.last_at = now
            v.src = src
            if user_id:
                v.user_id = user_id
    return True


# ------------------------------------------------------------------ o'z statistikasi
def _provider(u: User) -> str:
    if u.google_sub:
        return "google"
    if u.telegram_id:
        return "telegram"
    return "email"


def collect_own(now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    start = _day_start(now)
    week = start - timedelta(days=6)
    month = start - timedelta(days=29)
    with Session() as s:
        n = lambda q: int(s.scalar(q) or 0)  # noqa: E731
        users = list(s.execute(select(User.id, User.name, User.google_sub, User.telegram_id, User.created)).all())
        providers: dict[str, int] = {}
        providers7d: dict[str, int] = {}
        signups14 = [0] * 14
        for u in users:
            p = _provider(u)
            providers[p] = providers.get(p, 0) + 1
            created = _utc(u.created)
            if created and created >= week:
                providers7d[p] = providers7d.get(p, 0) + 1
            if created:
                idx = 13 - (start - _day_start(created)).days
                if 0 <= idx < 14:
                    signups14[idx] += 1
        days14 = [_day(start - timedelta(days=13 - i)) for i in range(14)]
        vis = dict(s.execute(select(Visit.day, func.count()).where(Visit.day.in_(days14)).group_by(Visit.day)).all())
        by_src = {"web": 0, "app": 0, "tg": 0}
        for src, c in s.execute(select(Visit.src, func.count()).where(Visit.day == _day(now)).group_by(Visit.src)).all():
            if src in by_src:
                by_src[src] = int(c)
        recent = [{"name": (r.name or "Foydalanuvchi").split()[0][:24] if (r.name or "").strip() else "Foydalanuvchi",
                   "provider": _provider(r), "at": int(_utc(r.created).timestamp() * 1000)}
                  for r in sorted(users, key=lambda x: _utc(x.created) or now, reverse=True)[:12]]
        paid_today = select(Order).where(Order.status == "paid", Order.paid_at >= start)
        return {
            "app": "ApexTrader",
            "at": int(now.timestamp() * 1000),
            "online": n(select(func.count(func.distinct(Visit.device))).where(Visit.last_at > now - timedelta(minutes=5))),
            "visitorsToday": int(vis.get(_day(now), 0)),
            "visitorsYesterday": n(select(func.count()).select_from(Visit).where(Visit.day == _day(start - timedelta(seconds=1)))),
            "visitors7d": n(select(func.count(func.distinct(Visit.device))).where(Visit.day >= _day(week))),
            "bySrc": by_src,
            "users": len(users),
            "newToday": signups14[-1],
            "new7d": sum(signups14[-7:]),
            "supers": n(select(func.count()).select_from(Subscription).where(Subscription.expires_at > now)),
            "paidToday": n(select(func.count()).select_from(paid_today.subquery())),
            "paidTodayUsd": float(s.scalar(select(func.coalesce(func.sum(Order.amount_usd), 0)).where(Order.status == "paid", Order.paid_at >= start)) or 0),
            "paidMonthUsd": float(s.scalar(select(func.coalesce(func.sum(Order.amount_usd), 0)).where(Order.status == "paid", Order.paid_at >= month)) or 0),
            "pending": n(select(func.count()).select_from(Order).where(Order.status == "review"))
                       + n(select(func.count()).select_from(WalletTx).where(WalletTx.status == "review")),
            "providers": providers,
            "providers7d": providers7d,
            "signups14": signups14,
            "visitors14": [int(vis.get(d, 0)) for d in days14],
            "recent": recent,
            # ApexTrader'ga xos: savdo faolligi
            "binanceUsers": n(select(func.count(func.distinct(ApiKey.user_id)))),
            "botsActive": n(select(func.count()).select_from(Bot).where(Bot.active.is_(True))),
            "tradesToday": n(select(func.count()).select_from(Trade).where(Trade.mode != "reference", Trade.created >= start)),
            "signalsToday": n(select(func.count()).select_from(Signal).where(Signal.created >= start)),
            "signalsOpen": n(select(func.count()).select_from(Signal).where(Signal.status == "open")),
        }


# ------------------------------------------------------------------ Voila / Go Topic
def _sign_header(path: str, key_b64: str) -> str:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    ts = str(int(time.time() * 1000))
    key = Ed25519PrivateKey.from_private_bytes(base64.b64decode(key_b64))
    return f"{ts}." + base64.b64encode(key.sign(f"{ts}:{path}".encode())).decode()


def sign_key_b64() -> str:
    """Imzo kaliti: DASH_SIGN_KEY (32 bayt, base64) yoki serverning SECRET_KEY'sidan HMAC bilan hosil qilingan.
    Shunda alohida maxfiy kalit saqlash shart emas; SECRET_KEY almashtirilsa — Voila/Go Topic'dagi ochiq kalit ham yangilanadi."""
    explicit = os.environ.get("DASH_SIGN_KEY", "").strip()
    if explicit:
        return explicit
    secret = os.environ.get("SECRET_KEY", "")
    if len(secret) < 16:
        return ""
    import hashlib
    import hmac
    return base64.b64encode(hmac.new(secret.encode(), b"apex-dashboard-ed25519-v1", hashlib.sha256).digest()).decode()


def public_key_b64() -> str:
    """Voila / Go Topic kodiga yoziladigan ochiq kalit (maxfiy emas)."""
    from cryptography.hazmat.primitives import serialization as S
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    k = sign_key_b64()
    if not k:
        return ""
    pub = Ed25519PrivateKey.from_private_bytes(base64.b64decode(k)).public_key()
    return base64.b64encode(pub.public_bytes(S.Encoding.Raw, S.PublicFormat.Raw)).decode()


def fetch_peer(url: str, key_b64: str | None = None, opener=urllib.request.urlopen) -> dict | None:
    key_b64 = (key_b64 if key_b64 is not None else sign_key_b64()).strip()
    if not key_b64 or not url:
        return None
    path = urllib.parse.urlparse(url).path
    try:
        req = urllib.request.Request(url, headers={"x-apex-dash": _sign_header(path, key_b64), "User-Agent": "apextrader-dashboard/1"})
        with opener(req, timeout=8) as r:
            data = json.loads(r.read().decode())
        return data if isinstance(data.get("users"), int) else None
    except Exception as e:  # tarmoq, 403 (hali yangi kod chiqmagan) va h.k.
        log.info("dashboard peer %s: %s", url, e)
        return None


_cache: dict = {"at": 0.0, "data": None}


def dashboard(force: bool = False) -> dict:
    """Uchala ilova; 30 soniyalik kesh (sahifa har 30 s da yangilanadi)."""
    if not force and _cache["data"] and time.monotonic() - _cache["at"] < 25:
        return _cache["data"]
    data = {"at": int(time.time() * 1000), "apex": collect_own(),
            **{k: fetch_peer(u) for k, u in PEERS.items()}}
    _cache.update(at=time.monotonic(), data=data)
    return data

