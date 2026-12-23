"""So'rov limiti, mijoz IP manzili va xavfsizlik sarlavhalari (xalqaro beta, 2026-12-23).

IP: Railway chekkasi X-Real-IP'ni o'zi yozadi. X-Forwarded-For'ning birinchi qiymatini mijoz o'zi yuborishi mumkin,
shuning uchun u hech qayerda ishonchli manba emas.
Limitlar jarayon xotirasida: server bitta nusxada ishlaydi (dvigatel ham shuni talab qiladi).
"""
from __future__ import annotations

import os
import re
import threading
import time

from fastapi import Request
from fastapi.responses import JSONResponse

MIN, HOUR = 60, 3600
# (usul, yo'l) → (guruh, soni, oyna). Bitta mobil IP ortida ko'p odam bo'ladi, shuning uchun IP chegaralari keng.
RULES: tuple[tuple[str, re.Pattern, str, int, int], ...] = tuple((m, re.compile(p), g, n, w) for m, p, g, n, w in (
    ("POST", r"^(/api/auth/register|/signup)$", "register", 20, HOUR),
    ("POST", r"^(/api)?/auth/telegram/start$", "tg-start", 60, 10 * MIN),
    ("POST", r"^(/api)?/auth/(telegram(/webapp|/widget)?|google)$", "social", 60, 10 * MIN),
    ("GET", r"^(/api)?/auth/telegram/check$", "tg-check", 600, 10 * MIN),
    ("GET", r"^/api/auth/email$", "email", 60, 10 * MIN),
    ("POST", r"^(/api)?/keys$", "keys", 15, HOUR),
    ("POST", r"^/api/billing/(order|card)$|^/premium/(order|card)$", "billing", 20, HOUR),
    ("POST", r"^/api/wallet/(deposit|withdraw)$", "wallet", 20, HOUR),
    ("POST", r"^/api/reviews$", "reviews", 10, HOUR),
    ("POST", r"^/api/alerts$", "alerts", 60, HOUR),
    ("POST", r"^/api/client-error$", "client-error", 20, 10 * MIN),
))
ANY_WRITE = ("write", 600, 10 * MIN)      # qolgan barcha yozuv so'rovlari uchun umumiy chegara
WEBHOOKS = ("/api/billing/payme", "/api/billing/click/", "/api/billing/paynet", "/uws")   # to'lov tizimlari qayta urinadi: cheklanmaydi

_hits: dict[tuple[str, str], list[float]] = {}
_lock = threading.Lock()


def client_ip(request: Request) -> str:
    return (request.headers.get("x-real-ip") or "").strip() or (request.client.host if request.client else "")


def take(group: str, who: str, limit: int, window: int, now: float | None = None) -> int:
    """0 — ruxsat; aks holda necha soniyadan keyin bo'shaydi."""
    t = time.monotonic() if now is None else now
    with _lock:
        if len(_hits) > 20_000:
            for k in [k for k, v in _hits.items() if not v or v[-1] < t - HOUR]:
                del _hits[k]
        v = [x for x in _hits.get((group, who), []) if x > t - window]
        if len(v) >= limit:
            _hits[(group, who)] = v
            return max(1, int(v[0] + window - t) + 1)
        v.append(t)
        _hits[(group, who)] = v
        return 0


def reset() -> None:
    with _lock:
        _hits.clear()


def check(request: Request) -> int:
    if os.environ.get("RATE_LIMITS", "1") == "0":
        return 0
    m, p = request.method, request.url.path
    if p.startswith(WEBHOOKS):
        return 0
    ip = client_ip(request) or "-"
    for method, rx, group, n, w in RULES:
        if m == method and rx.match(p):
            return take(group, ip, n, w)
    if m in ("POST", "PUT", "PATCH", "DELETE"):
        return take(ANY_WRITE[0], ip, ANY_WRITE[1], ANY_WRITE[2])
    return 0


# Telegram Web Mini App'ni iframe ichida ochadi; boshqa hech qaysi sayt ilovani o'z sahifasiga joylay olmaydi.
HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; base-uri 'self'; object-src 'none'",
    "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
}


async def middleware(request: Request, call_next):
    wait = check(request)
    if wait:
        resp = JSONResponse({"message": "Juda ko'p urinish. Birozdan keyin qayta urining.", "wait": wait}, status_code=429,
                            headers={"Retry-After": str(wait)})
    else:
        resp = await call_next(request)
    for k, v in HEADERS.items():
        resp.headers.setdefault(k, v)
    if os.environ.get("RAILWAY_ENVIRONMENT"):
        resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
    return resp
