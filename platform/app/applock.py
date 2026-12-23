"""Ilova qulfi va sessiyalar: 4 raqamli PIN, barmoq izi / Face ID (Telegram yoki WebAuthn), faol kirishlar.

- PIN hech qayerda ochiq saqlanmaydi: SECRET_KEY bilan HMAC, ustidan scrypt.
- Qulf SERVERDA: PIN qo'yilgan bo'lsa va sessiya ochilmagan bo'lsa, ruxsat ro'yxatidan (OPEN) boshqa hamma yo'l 423 qaytaradi.
- Urinishlar hisobda sanaladi (sessiyada emas): qayta kirish hisoblagichni nolga tushirmaydi.
- Har kirish user_sessions'da; bekor qilingan sessiyaning cookie'si ishlamaydi.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import secrets
import threading
import time
from urllib.parse import quote, urlparse

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import case, delete, select, update
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from . import auth as au
from .db import Session, User, UserPasskey, UserSecurity, UserSession
from .security import SECRET_KEY, check_password, hash_password

log = logging.getLogger("apex.applock")
router = APIRouter(prefix="/api")

PIN_LEN = 4
CODE_LEN = 6                                    # Telegram'ga ketadigan tiklash kodi
FREE_TRIES = 5                                  # shuncha xatodan keyin kutish boshlanadi
# 4 raqam — atigi 10 000 variant, shuning uchun kutish tez uzayadi (5-, 6-, 7-, 8-, 9- va keyingi xatolar)
FAIL_DECAY = 24 * 3600
SESSION_FAILS = 7                               # bitta kirishdan shuncha ketma-ket xato — o'sha kirish yopiladi
COOLDOWNS = (5 * 60, 15 * 60, 60 * 60, 6 * 3600, 24 * 3600)
UNLOCK_TTL = 15 * 60                            # shuncha faoliyatsizlikdan keyin server o'zi qulflaydi
SESSION_TTL = 14 * 24 * 3600                    # SessionMiddleware max_age bilan bir xil
TOUCH_EVERY = 60
RESET_TTL, RESET_TRIES = 10 * 60, 5
RESET_GAPS = (10 * 60, 60 * 60, 24 * 3600)
BY_PASSWORD = "password"                        # reset_hash o'rnida: kod emas, hisob paroli tekshiriladi
CHALLENGE_TTL = 2 * 60

# Qulflangan sessiyaga ham ochiq yo'llar. Qolgan hammasi yopiq — yangi endpoint avtomatik himoyalanadi.
OPEN_EXACT = {"/", "/health", "/health/binance", "/health/market", "/logout", "/api/me", "/api/ping", "/api/auth/logout",
              "/api/markets", "/api/chart", "/api/pin/verify", "/api/pin/lock", "/api/pin/reset", "/api/pin/reset/confirm",
              "/api/bio/challenge", "/api/bio/verify"}
OPEN_PREFIX = ("/assets/", "/static/", "/3d/", "/sfx/", "/api/price/", "/api/spark/")
QUIET = {"/api/me", "/api/ping", "/api/portfolio", "/api/strategies", "/api/control", "/api/chat/feed", "/api/chat/unread"}                # fon so'rovlari: qulf muddatini uzaytirmaydi


def _err(msg: str, code: int = 400, **extra):
    return JSONResponse({"message": msg, **extra}, status_code=code)


def _db():
    with Session() as s:
        yield s


def _now() -> int:
    return int(time.time())


def _device(ua: str) -> str:
    system = next((n for k, n in (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"),
                                  ("Macintosh", "Mac"), ("Linux", "Linux")) if k in ua), "Noma'lum qurilma")
    app = next((n for k, n in (("Telegram", "Telegram"), ("Edg/", "Edge"), ("OPR/", "Opera"), ("SamsungBrowser", "Samsung Internet"),
                               ("Firefox", "Firefox"), ("Chrome", "Chrome"), ("Safari", "Safari")) if k in ua), "")
    return f"{system} · {app}" if app else system


def _drop(s, sid: str | None) -> None:
    if sid:
        s.execute(update(UserSession).where(UserSession.sid == sid).values(revoked=True, unlocked_at=0))


def start_session(request: Request, uid: int) -> None:
    """Muvaffaqiyatli kirish: yangi sid (eski cookie nusxasi ishlamay qoladi)."""
    sid, t = secrets.token_urlsafe(32), _now()
    with Session() as s:
        _drop(s, request.session.get("sid"))
        s.execute(delete(UserSession).where(UserSession.user_id == uid, UserSession.last_seen < t - SESSION_TTL))
        s.add(UserSession(sid=sid, user_id=uid, device=_device(request.headers.get("user-agent", "")), created=t, last_seen=t))
        s.commit()
    request.session["uid"], request.session["sid"] = uid, sid


def end_session(request: Request) -> None:
    with Session() as s:
        _drop(s, request.session.get("sid"))
        s.commit()
    request.session.clear()


def _is_open(path: str) -> bool:
    return path in OPEN_EXACT or path.startswith(OPEN_PREFIX) or ("/" not in path[1:] and "." in path)


def _unlocked(row: UserSession, t: int) -> bool:
    return t - row.unlocked_at < UNLOCK_TTL


def _check(session: dict, path: str) -> str:
    """'ok' | 'gone' (sessiya bekor) | 'locked'."""
    t, uid = _now(), session["uid"]
    with Session() as s:
        # sid'siz (sessiyalar ro'yxatidan oldingi) cookie qabul qilinmaydi: uni bekor qilib bo'lmaydi — bir marta qayta kiriladi
        row = s.scalar(select(UserSession).where(UserSession.sid == session.get("sid", "")))
        if row is None or row.revoked or row.user_id != uid:
            return "gone"
        locked = bool(s.scalar(select(UserSecurity.pin_hash).where(UserSecurity.user_id == uid))) and not _unlocked(row, t)
        if t - row.last_seen >= TOUCH_EVERY:
            s.execute(update(UserSession).where(UserSession.id == row.id).values(last_seen=t))
        if not locked and row.unlocked_at and path not in QUIET and t - row.unlocked_at >= TOUCH_EVERY:
            # shart WHERE'da: shu orada bosilgan «qulflash» bekor bo'lib qolmasin
            s.execute(update(UserSession).where(UserSession.id == row.id, UserSession.unlocked_at > 0).values(unlocked_at=t))
        s.commit()
        return "locked" if locked and not _is_open(path) else "ok"


def _page_url(scope) -> str | None:
    """Brauzer sahifani ochyaptimi (API so'rovi emas): qulfda unga xom JSON emas, PIN ekrani kerak. Sahifa manzili yoki None."""
    if scope["method"] != "GET" or scope["path"].startswith("/api/"):
        return None
    head = {k: v.decode("latin-1") for k, v in scope["headers"] if k in (b"accept", b"sec-fetch-dest")}
    dest = head.get(b"sec-fetch-dest")
    if dest not in (None, "document", "iframe") or "text/html" not in head.get(b"accept", ""):
        return None
    q = scope.get("query_string", b"").decode("latin-1")
    return scope["path"] + (f"?{q}" if q else "")


class SessionGuard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope.get("session", {}).get("uid") or scope["path"].startswith(("/assets/", "/static/", "/3d/", "/sfx/")):
            return await self.app(scope, receive, send)
        res = await run_in_threadpool(_check, scope["session"], scope["path"])
        if res == "gone":
            scope["session"].clear()      # mehmon sifatida davom etadi; cookie ham tozalanadi
        elif res == "locked":
            page = _page_url(scope)
            if page:      # PIN ekrani ilovada; to'g'ri PIN'dan keyin ilova shu sahifaga qaytaradi (engine/next.ts)
                return await RedirectResponse(f"/?next={quote(page, safe='')}", status_code=302,
                                              headers={"Cache-Control": "no-store"})(scope, receive, send)
            return await _err("Ilova qulflangan — PIN kiriting", 423, locked=True)(scope, receive, send)
        await self.app(scope, receive, send)


# ------------------------------------------------------------------ PIN
def _pepper(value: str) -> str:
    return hmac.new(SECRET_KEY.encode(), b"pin:" + value.encode(), hashlib.sha256).hexdigest()


def _pin_problem(pin: str) -> str | None:
    if len(pin) != PIN_LEN or not (pin.isascii() and pin.isdigit()):
        return f"PIN {PIN_LEN} ta raqam bo'lishi kerak"
    return None   # oson kod ham mumkin (egasi 2026-12-22); taxmindan urinishlar chegarasi himoya qiladi


def _cooldown(fails: int) -> int:
    return 0 if fails < FREE_TRIES else COOLDOWNS[min(fails - FREE_TRIES, len(COOLDOWNS) - 1)]


def _wait_text(sec: int) -> str:
    if sec >= 2 * 3600:
        return f"{-(-sec // 3600)} soat"
    return f"{-(-sec // 60)} daqiqa" if sec >= 60 else f"{sec} soniya"


def _alert(u: User, text: str) -> None:
    if u.telegram_id:
        au.send_many([u.telegram_id], text)


def _try_pin(request: Request, s, u: User, pin: str):
    """None — to'g'ri. Urinish tekshiruvdan OLDIN hisobga yoziladi, parallel so'rovlar limitni aylanib o'tolmaydi.
    To'g'ri PIN faqat SHU kirishning xatolarini kechiradi: begona kirishdagi taxminlar egasi ilovani ochganda nolga tushmaydi."""
    sec = s.get(UserSecurity, u.id)
    if not sec or not sec.pin_hash:
        return _err("PIN qo'yilmagan", 409)
    t, seen = _now(), sec.fails
    if sec.locked_until > t:
        w = sec.locked_until - t
        return _err(f"Juda ko'p urinish. {_wait_text(w)}dan keyin qayta urining.", 429, wait=w)
    sid = request.session.get("sid", "")
    now_fails = 1 if t - sec.fail_at > FAIL_DECAY else seen + 1
    cd = _cooldown(now_fails)
    took = s.execute(update(UserSecurity).where(UserSecurity.user_id == u.id, UserSecurity.fails == seen, UserSecurity.locked_until <= t)
                     .values(fails=now_fails, fail_at=t, locked_until=t + cd if cd else 0)).rowcount
    if took:
        s.execute(update(UserSession).where(UserSession.sid == sid).values(pin_fails=UserSession.pin_fails + 1))
    s.commit()
    if not took:
        return _err("Bir vaqtda bir nechta urinish. Qayta urining.", 429)
    own = s.scalar(select(UserSession.pin_fails).where(UserSession.sid == sid)) or 0
    if check_password(_pepper(pin), sec.pin_hash):
        left = UserSecurity.fails - own
        s.execute(update(UserSecurity).where(UserSecurity.user_id == u.id).values(fails=case((left > 0, left), else_=0), locked_until=0))
        s.execute(update(UserSession).where(UserSession.sid == sid).values(pin_fails=0))
        s.commit()
        return None
    if own >= SESSION_FAILS:
        s.execute(update(UserSession).where(UserSession.sid == sid).values(revoked=True, unlocked_at=0))
        s.commit()
    if cd:
        if now_fails == FREE_TRIES:
            _alert(u, "⚠️ ApexTrader: PIN ketma-ket 5 marta noto'g'ri kiritildi. Bu siz bo'lmasangiz, ilovada "
                      "Profil → Xavfsizlik bo'limida faol kirishlarni tekshiring.")
        return _err(f"Noto'g'ri PIN. {_wait_text(cd)} kuting.", 429, wait=cd)
    return _err(f"Noto'g'ri PIN. Yana {FREE_TRIES - now_fails} ta urinish qoldi.", 403)


def _can_recover(u: User) -> bool:
    if u.password_hash:
        return True
    if not u.telegram_id:
        return False
    try:
        au._tg("sendChatAction", chat_id=u.telegram_id, action="typing")   # xabarsiz tekshiruv
        return True
    except Exception:
        return False


def _me(request: Request, s) -> User | None:
    return s.get(User, request.session.get("uid") or 0)


def _row(request: Request, s) -> UserSession | None:
    return s.scalar(select(UserSession).where(UserSession.sid == request.session.get("sid", "")))


def _unlock(request: Request, s) -> None:
    s.execute(update(UserSession).where(UserSession.sid == request.session.get("sid", "")).values(unlocked_at=_now()))
    s.commit()


def _save_pin(s, uid: int, pin: str) -> None:
    sec = s.get(UserSecurity, uid) or UserSecurity(user_id=uid)
    s.add(sec)
    sec.pin_hash, sec.fails, sec.locked_until = hash_password(_pepper(pin)), 0, 0
    sec.pin_len = len(pin)
    sec.reset_hash, sec.reset_tries, sec.reset_rounds = "", 0, 0
    s.execute(delete(UserPasskey).where(UserPasskey.user_id == uid))   # barmoq izi yangi PIN bilan qayta yoqiladi
    s.execute(update(UserSession).where(UserSession.user_id == uid).values(pin_fails=0))
    # boshqa qurilmalar yangi PIN bilan ochiladi
    s.execute(update(UserSession).where(UserSession.user_id == uid).values(unlocked_at=0))
    s.commit()


def status(s, request: Request, u: User) -> dict:
    sec, row = s.get(UserSecurity, u.id), _row(request, s)
    on = bool(sec and sec.pin_hash)
    return {"set": on, "len": sec.pin_len if on else PIN_LEN, "locked": on and not (row and row.user_id == u.id and not row.revoked and _unlocked(row, _now())),
            "recovery": "telegram" if u.telegram_id else "password" if u.password_hash else None}


@router.post("/pin")
def pin_set(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    """Yangi PIN yoki almashtirish (almashtirishda joriy PIN shart)."""
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    pin = str(b.get("pin", ""))
    if bad := _pin_problem(pin):
        return _err(bad)
    sec = s.get(UserSecurity, u.id)
    if sec and sec.pin_hash and (e := _try_pin(request, s, u, str(b.get("current", "")))):
        return e
    _save_pin(s, u.id, pin)
    _unlock(request, s)
    return {"ok": True, "warn": None if _can_recover(u) else
            "PIN qo'yildi. Diqqat: bot sizga yoza olmayapti, PIN'ni unutsangiz tiklash kodi kelmaydi. Telegram'da botni ochib /start bosing."}


@router.post("/pin/verify")
def pin_verify(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    if e := _try_pin(request, s, u, str(b.get("pin", ""))):
        return e
    _unlock(request, s)
    return {"ok": True}


@router.post("/pin/lock")
def pin_lock(request: Request, s=Depends(_db)):
    s.execute(update(UserSession).where(UserSession.sid == request.session.get("sid", "")).values(unlocked_at=0))
    s.commit()
    return {"ok": True}


@router.post("/pin/off")
def pin_off(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    if e := _try_pin(request, s, u, str(b.get("current", ""))):
        return e
    s.execute(update(UserSecurity).where(UserSecurity.user_id == u.id).values(pin_hash=""))
    s.execute(delete(UserPasskey).where(UserPasskey.user_id == u.id))
    s.commit()
    return {"ok": True}


# ------------------------------------------------------------------ PIN'ni tiklash (Telegram kodi yoki hisob paroli)
@router.post("/pin/reset")
def reset_start(request: Request, s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    sec, t = s.get(UserSecurity, u.id), _now()
    if not sec or not sec.pin_hash:
        return _err("PIN qo'yilmagan", 409)
    if not u.telegram_id:
        return _err("Hisobga Telegram ulanmagan", 409)
    code = f"{secrets.randbelow(10 ** 6):06d}"
    if (w := _open_round(s, sec, request, t, _pepper(f"reset:{u.id}:{code}"))):
        return _err(f"Kod yuborilgan. Yangisini {_wait_text(w)}dan keyin so'rang.", 429)
    try:
        au._tg("sendMessage", chat_id=u.telegram_id,
               text=f"ApexTrader: PIN'ni tiklash kodi — {code}\n10 daqiqa amal qiladi. Kodni hech kimga bermang. "
                    "Buni siz so'ramagan bo'lsangiz, ilovadagi faol kirishlarni tekshiring.")
    except Exception as e:
        log.warning("reset code: %s", type(e).__name__)
        by_pw = bool(u.password_hash)   # bot yoza olmasa va parol bo'lsa — shu sessiyaga parol yo'li ochiladi
        s.execute(update(UserSecurity).where(UserSecurity.user_id == u.id)
                  .values(reset_hash=BY_PASSWORD) if by_pw else
                  update(UserSecurity).where(UserSecurity.user_id == u.id).values(reset_at=0, reset_hash=""))
        s.commit()
        if by_pw:
            return {"ok": True, "password": True}
        return _err("Telegram'ga kod yuborib bo'lmadi. Botni ochib /start bosing va qayta urining.", 502)
    return {"ok": True}


def _open_round(s, sec: UserSecurity, request: Request, t: int, value: str) -> int:
    """Yangi tiklash bosqichi (shu sessiyaga bog'langan). 0 — ochildi, aks holda kutish soniyasi.
    5 ta xatodan keyingi har bosqich kutishni uzaytiradi: 10 daqiqa → 1 soat → 24 soat."""
    gap = RESET_GAPS[min(sec.reset_rounds, len(RESET_GAPS) - 1)]
    took = s.execute(update(UserSecurity).where(UserSecurity.user_id == sec.user_id, UserSecurity.reset_at <= t - gap)
                     .values(reset_at=t, reset_tries=0, reset_hash=value, reset_sid=request.session.get("sid", ""))).rowcount
    s.commit()
    s.refresh(sec)
    return 0 if took else max(1, sec.reset_at + gap - t)


@router.post("/pin/reset/confirm")
def reset_confirm(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    pin, t = str(b.get("pin", "")), _now()
    if bad := _pin_problem(pin):
        return _err(bad)
    sec = s.get(UserSecurity, u.id)
    if not sec or not sec.pin_hash:
        return _err("PIN qo'yilmagan", 409)
    if not u.telegram_id:
        if not u.password_hash:
            return _err("Bu hisobni tiklash uchun yordamga yozing", 409)
        _open_round(s, sec, request, t, BY_PASSWORD)
    took = s.execute(update(UserSecurity).where(UserSecurity.user_id == u.id, UserSecurity.reset_tries < RESET_TRIES,
                                                UserSecurity.reset_at > t - RESET_TTL, UserSecurity.reset_hash != "",
                                                UserSecurity.reset_sid == request.session.get("sid", ""))
                     .values(reset_tries=UserSecurity.reset_tries + 1,
                             reset_rounds=UserSecurity.reset_rounds + case((UserSecurity.reset_tries == RESET_TRIES - 1, 1), else_=0))).rowcount
    s.commit()
    s.refresh(sec)
    if not took:
        return _err("Urinishlar tugadi yoki kod eskirgan. Keyinroq qayta boshlang.", 429)
    by_password = sec.reset_hash == BY_PASSWORD
    if by_password:
        ok = check_password(str(b.get("password", "")), u.password_hash)
    else:
        ok = hmac.compare_digest(sec.reset_hash, _pepper(f"reset:{u.id}:{b.get('code', '')}"))
    if not ok:
        return _err("Parol noto'g'ri" if by_password else "Kod noto'g'ri", 403)
    _save_pin(s, u.id, pin)
    s.execute(update(UserSession).where(UserSession.user_id == u.id, UserSession.sid != request.session.get("sid", ""))
              .values(revoked=True))   # tiklash — boshqa kirishlarga ishonmaymiz
    _unlock(request, s)
    _alert(u, "🔐 ApexTrader: PIN kodingiz tiklandi. Boshqa qurilmalardagi kirishlar yopildi.")
    return {"ok": True}


# ------------------------------------------------------------------ parol bilan kirish limiti (jarayon xotirasida)
_login_fails: dict[tuple, list[int]] = {}
_login_lock = threading.Lock()
LOGIN_WINDOW, LOGIN_PER_IP, LOGIN_PER_EMAIL = 15 * 60, 10, 60


def login_attempt(request: Request, email: str) -> bool:
    """Urinishni oldindan yozadi; False — limit tugagan. Muvaffaqiyatda login_ok chaqiriladi."""
    ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    t, email = _now(), email.strip().lower()
    with _login_lock:
        if len(_login_fails) > 5000:
            for k in [k for k, v in _login_fails.items() if v[-1] < t - LOGIN_WINDOW]:
                del _login_fails[k]
        rows = []
        for key, cap in (((email, ip), LOGIN_PER_IP), ((email,), LOGIN_PER_EMAIL)):
            v = [x for x in _login_fails.get(key, []) if x > t - LOGIN_WINDOW]
            if len(v) >= cap:
                return False
            rows.append((key, v))
        for key, v in rows:
            _login_fails[key] = [*v, t]
        return True


def login_ok(request: Request, email: str) -> None:
    ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    with _login_lock:
        _login_fails.pop((email.strip().lower(), ip), None)


# ------------------------------------------------------------------ faol kirishlar
@router.get("/sessions")
def sessions(request: Request, s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    rows = s.scalars(select(UserSession).where(UserSession.user_id == u.id, UserSession.revoked.is_(False),
                                               UserSession.last_seen > _now() - SESSION_TTL)
                     .order_by(UserSession.last_seen.desc()).limit(30))
    return {"sessions": [{"id": r.id, "device": r.device, "created": r.created * 1000, "seen": r.last_seen * 1000,
                          "current": r.sid == request.session.get("sid")} for r in rows]}


@router.post("/sessions/revoke")
def sessions_revoke(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    """{"id": n} — bitta kirish; {"others": true} — shu qurilmadan boshqa hammasi."""
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    q = update(UserSession).where(UserSession.user_id == u.id, UserSession.sid != request.session.get("sid", ""))
    if b.get("others") is not True:
        if not isinstance(b.get("id"), int):
            return _err("Kirish tanlanmagan")
        q = q.where(UserSession.id == b["id"])
    else:   # boshqa qurilmalardagi barmoq izi / Face ID kalitlari ham o'chadi
        s.execute(delete(UserPasskey).where(UserPasskey.user_id == u.id, UserPasskey.cred_id != str(b.get("keep", ""))))
    n = s.execute(q.values(revoked=True, unlocked_at=0)).rowcount
    s.commit()
    return {"ok": True, "revoked": n}


# ------------------------------------------------------------------ barmoq izi / Face ID (WebAuthn)
def _unb64(v: object) -> bytes:
    t = str(v)
    return base64.urlsafe_b64decode(t + "=" * (-len(t) % 4))


@router.post("/bio/challenge")
def bio_challenge(request: Request, s=Depends(_db)):
    if not _me(request, s):
        return _err("Avval kiring", 401)
    ch = secrets.token_urlsafe(32)
    s.execute(update(UserSession).where(UserSession.sid == request.session.get("sid", "")).values(challenge=ch, challenge_at=_now()))
    s.commit()
    return {"challenge": ch}


def _client_ok(request: Request, s, raw: bytes, kind: str) -> bool:
    """clientDataJSON: turi, manbasi va shu sessiyaga berilgan bir martalik challenge."""
    row = _row(request, s)
    if not row or not row.challenge:
        return False
    ch, fresh = row.challenge, _now() - row.challenge_at < CHALLENGE_TTL
    used = s.execute(update(UserSession).where(UserSession.id == row.id, UserSession.challenge == ch).values(challenge="")).rowcount
    s.commit()
    d = json.loads(raw)
    return bool(used and fresh and d.get("type") == kind and hmac.compare_digest(str(d.get("challenge", "")).encode(), ch.encode())
                and urlparse(str(d.get("origin", ""))).netloc == request.headers.get("host"))


def _load_key(der: bytes):
    from cryptography.hazmat.primitives.asymmetric import ec, rsa
    from cryptography.hazmat.primitives.serialization import load_der_public_key
    k = load_der_public_key(der)
    if not isinstance(k, (ec.EllipticCurvePublicKey, rsa.RSAPublicKey)):
        raise ValueError("kalit turi")
    return k


def _signed(key, sig: bytes, data: bytes) -> bool:
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, padding
    try:
        if isinstance(key, ec.EllipticCurvePublicKey):
            key.verify(sig, data, ec.ECDSA(hashes.SHA256()))
        else:
            key.verify(sig, data, padding.PKCS1v15(), hashes.SHA256())
        return True
    except InvalidSignature:
        return False


@router.post("/bio")
def bio_add(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    sec = s.get(UserSecurity, u.id)
    if not sec or not sec.pin_hash:
        return _err("Avval PIN qo'ying", 409)
    was = sec.pin_hash
    if e := _try_pin(request, s, u, str(b.get("current", ""))):   # ochiq turgan telefondan begona kalit qo'shib bo'lmasin
        return e
    cid = str(b.get("id", ""))
    try:
        if not 16 <= len(cid) <= 400 or not _client_ok(request, s, _unb64(b.get("client")), "webauthn.create"):
            raise ValueError
        der = _unb64(b.get("key"))
        _load_key(der)
    except Exception:
        return _err("Qurilma tasdiqlanmadi")
    if not _pin_same(s, u.id, was):
        return _err("PIN almashdi. Qayta urining.", 409)
    s.add(UserPasskey(user_id=u.id, cred_id=cid, public_key=base64.b64encode(der).decode(), created=_now()))
    try:
        s.commit()
    except IntegrityError:
        s.rollback()
        return _err("Bu qurilma allaqachon qo'shilgan", 409)
    _alert(u, "🔐 ApexTrader: hisobingizga barmoq izi / Face ID bilan ochish qo'shildi. Bu siz bo'lmasangiz, PIN kodni almashtiring.")
    return {"ok": True}


def _tg_hash(uid: int, token: str) -> str:
    return "tg:" + _pepper(f"bio:{uid}:{token}")


def _pin_same(s, uid: int, was: str) -> bool:
    """Kalit qo'shilayotganda PIN almashib qolmaganmi (qator qulflanadi)."""
    return s.scalar(select(UserSecurity.pin_hash).where(UserSecurity.user_id == uid).with_for_update()) == was


@router.post("/bio/tg")
def bio_tg_add(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    """Telegram ichida (WebAuthn yo'q): bir martalik beriladigan tasodifiy token Telegram'ning himoyalangan xotirasiga
    yoziladi va faqat barmoq izi / yuz tasdiqlangach qaytadi. Serverda faqat xeshi turadi."""
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    sec = s.get(UserSecurity, u.id)
    if not sec or not sec.pin_hash:
        return _err("Avval PIN qo'ying", 409)
    was = sec.pin_hash
    if e := _try_pin(request, s, u, str(b.get("current", ""))):
        return e
    if not _pin_same(s, u.id, was):
        return _err("PIN almashdi. Qayta urining.", 409)
    cid, token = "tg:" + secrets.token_urlsafe(16), secrets.token_urlsafe(32)
    s.add(UserPasskey(user_id=u.id, cred_id=cid, public_key=_tg_hash(u.id, token), created=_now()))
    s.commit()
    _alert(u, "🔐 ApexTrader: hisobingizga barmoq izi / Face ID bilan ochish qo'shildi. Bu siz bo'lmasangiz, PIN kodni almashtiring.")
    return {"ok": True, "id": cid, "token": token}


@router.post("/bio/verify")
def bio_verify(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    try:
        pk = s.scalar(select(UserPasskey).where(UserPasskey.user_id == u.id, UserPasskey.cred_id == str(b.get("id", ""))))
        if pk and pk.public_key.startswith("tg:"):
            if not hmac.compare_digest(pk.public_key, _tg_hash(u.id, str(b.get("token", "")))):
                raise ValueError
            _unlock(request, s)
            return {"ok": True}
        client, data = _unb64(b.get("client")), _unb64(b.get("data"))
        rp = hashlib.sha256((request.url.hostname or "").encode()).digest()
        ok = bool(pk) and _client_ok(request, s, client, "webauthn.get") and len(data) >= 37 and data[:32] == rp \
            and data[32] & 0x05 == 0x05 and _signed(_load_key(base64.b64decode(pk.public_key)), _unb64(b.get("sig")),
                                                    data + hashlib.sha256(client).digest())   # 0x05: foydalanuvchi bor + tekshirilgan
    except Exception:
        ok = False
    if not ok:
        return _err("Barmoq izi tasdiqlanmadi — PIN bilan kiring.", 403)
    _unlock(request, s)
    return {"ok": True}


@router.post("/bio/off")
def bio_off(request: Request, b: dict = Body(default={}), s=Depends(_db)):
    u = _me(request, s)
    if not u:
        return _err("Avval kiring", 401)
    s.execute(delete(UserPasskey).where(UserPasskey.user_id == u.id, UserPasskey.cred_id == str(b.get("id", ""))))
    s.commit()
    return {"ok": True}
