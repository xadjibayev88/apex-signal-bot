"""Apexory — veb ilova (FastAPI + server tomonda chiziladigan sahifalar)."""
from __future__ import annotations

import logging
import mimetypes
import os
import secrets
import threading
import time
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from starlette.middleware.gzip import GZipMiddleware
from starlette.middleware.sessions import SessionMiddleware

from . import analysis as an
from . import auth as au
from . import billing as bl
from .autosig import routes as autosig_routes
from .autosig import service as autosig
from . import copyset
from . import engine as eng
from . import journal
from . import keycheck
from .binance import Binance, ExchangeError
from . import portfolio as pf
from . import sigcard
from .db import ApiKey, Bot, EquitySnap, Order, Receipt, Session, Signal, Trade, User, UserPasskey, UserSecurity, UserSession, init_db
from . import applock, backup, compliance, monitor, netguard, public_pages
from .security import keys_persistent
from .security import SECRET_KEY, check_password, decrypt, hash_password

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
BASE = Path(__file__).parent
ADMIN_TG_IDS = {int(x) for x in os.environ.get("ADMIN_TELEGRAM_IDS", "").replace(" ", "").split(",") if x.isdigit()}
ADMIN_EMAILS = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}
APP_NAME = os.environ.get("APP_NAME", "Apexory")


def purge_signals_window() -> int:
    """PURGE_SIGNALS_FROM..PURGE_SIGNALS_TO (ISO, UTC) oralig'ida yaratilgan signallarni o'chiradi (statistikani tozalash).
    Faqat shu oraliq: takroriy ishga tushishda boshqa signallarga tegmaydi. Real (live) ochiq savdosi bor signal o'chirilmaydi."""
    a, b = os.environ.get("PURGE_SIGNALS_FROM", ""), os.environ.get("PURGE_SIGNALS_TO", "")
    if not (a and b):
        return 0
    from .autosig.models import SignalPost
    try:
        lo, hi = (_dt.fromisoformat(x.replace("Z", "+00:00")) for x in (a, b))
    except ValueError:
        return 0
    n = 0
    with Session() as s:
        for g in list(s.scalars(select(Signal).where(Signal.created >= lo, Signal.created < hi))):
            trades = list(s.scalars(select(Trade).where(Trade.signal_id == g.id)))
            if any(t.mode == "live" and t.status == "open" for t in trades):
                logging.getLogger("apex").warning("#%s o'chirilmadi: real ochiq savdo bor", g.id)
                continue
            for t in trades:
                s.delete(t)
            p = s.get(SignalPost, g.id)
            if p:
                s.delete(p)
            s.flush()
            s.delete(g)
            n += 1
        s.commit()
    if n:
        logging.getLogger("apex").info("Tozalandi: %s ta signal (%s .. %s)", n, a, b)
    return n


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    monitor.install()
    if not keys_persistent():
        logging.getLogger("apex").error("SECRET_KEY / ENCRYPTION_KEY qo'yilmagan: birja kalitlari qabul qilinmaydi")
    purge_signals_window()
    backup_stop = backup.start() if os.environ.get("ENGINE_DISABLED") != "1" else None
    stop = eng.start_engine() if os.environ.get("ENGINE_DISABLED") != "1" else None
    tg = au.start_bot() if os.environ.get("ENGINE_DISABLED") != "1" else None
    auto_stop = autosig.start() if os.environ.get("ENGINE_DISABLED") != "1" else None
    from . import alerts as _alerts
    alert_stop = _alerts.start() if os.environ.get("ENGINE_DISABLED") != "1" else None
    from . import hike as _hike
    hike_stop = _hike.start() if os.environ.get("ENGINE_DISABLED") != "1" else None
    equity_stop = pf.start(eng._client_for) if os.environ.get("ENGINE_DISABLED") != "1" else None
    from . import control as _control
    control_stop = _control.start() if os.environ.get("ENGINE_DISABLED") != "1" else None
    know_stop = None
    if os.environ.get("ENGINE_DISABLED") != "1":
        _voice.start()
        know_stop = _know.start()
    yield
    for ev in (stop, tg, auto_stop, alert_stop, hike_stop, equity_stop, control_stop, backup_stop, know_stop):
        if ev:
            ev.set()


# Yengil Docker rasmida bu turlar ro'yxatda yo'q: rasm "text/plain" bo'lib ketmasin
MIME = {".avif": "image/avif", ".webp": "image/webp", ".woff2": "font/woff2", ".wav": "audio/wav", ".webmanifest": "application/manifest+json"}
for _ext, _kind in MIME.items():
    mimetypes.add_type(_kind, _ext)
app = FastAPI(title=APP_NAME, lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(applock.SessionGuard)   # SessionMiddleware'dan ichkarida: sessiya bekor qilinganmi, PIN qulfimi
app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY, same_site="lax",
                   https_only=os.environ.get("RAILWAY_ENVIRONMENT") is not None, max_age=14 * 24 * 3600)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.middleware("http")(monitor.middleware)
app.middleware("http")(netguard.middleware)
app.include_router(monitor.router)
app.include_router(compliance.router)
app.include_router(public_pages.router)


@app.middleware("http")
async def cache_static(request: Request, call_next):
    resp = await call_next(request)
    if request.url.path.startswith("/assets/") and resp.status_code in (200, 304):
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif request.url.path.startswith("/static/") and resp.status_code in (200, 304):
        long = "v=" in request.url.query or request.url.path.startswith(("/static/coins/", "/static/brand/", "/static/icons/"))
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable" if long else "public, max-age=86400"
    elif request.url.path.startswith(("/3d/", "/ui/", "/sfx/")) and resp.status_code in (200, 304):
        resp.headers["Cache-Control"] = "public, max-age=86400"
    return resp
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")
templates = Jinja2Templates(directory=BASE / "templates")
app.include_router(autosig_routes.router)
import base64 as _b64
import json as _json
import re as _re
from datetime import datetime as _dt, timezone as _tz

from markupsafe import Markup, escape


def _data_uri(name: str) -> str:
    return "data:image/png;base64," + _b64.b64encode((BASE / "static" / "glass" / name).read_bytes()).decode()


GLASS = {k: _data_uri(f"{k}.png") for k in ("pill", "card", "round")}
COINS = _json.loads((BASE / "static" / "coins" / "index.json").read_text())


def coin_base(symbol: str) -> str:
    b = symbol.upper()
    b = b[:-4] if b.endswith("USDT") else b
    return _re.sub(r"^1000+", "", b) or b


def coin(symbol: str, size: str = "") -> Markup:
    """Tanga belgisi: haqiqiy logotip, bo'lmasa harfli gradient doira."""
    b = coin_base(symbol)
    cls = f"coin {size}".strip()
    if b.lower() in COINS:
        return Markup(f'<span class="{cls}"><img src="/static/coins/{escape(b.lower())}.svg" alt="{escape(b)}" loading="lazy"></span>')
    return Markup(f'<span class="{cls} letter" data-coin="{escape(b)}">{escape(b[:3])}</span>')


def icon(name: str, cls: str = "") -> Markup:
    return Markup(f'<svg class="i {escape(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
                  f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-{escape(name)}"/></svg>')


def ago(t) -> str:
    if not t:
        return ""
    if t.tzinfo is None:
        t = t.replace(tzinfo=_tz.utc)
    sec = int((_dt.now(_tz.utc) - t).total_seconds())
    if sec < 60:
        return "hozir"
    if sec < 3600:
        return f"{sec // 60} daq oldin"
    if sec < 86400:
        return f"{sec // 3600} soat oldin"
    return f"{sec // 86400} kun oldin"


def ladder(side: str, entry: float, stop: float, targets: list, price: float | None) -> dict:
    """Stop → kirish → targetlar shkalasi (0–100%). SHORT uchun teskari yo'nalish."""
    lo, hi = stop, targets[-1] if targets else entry
    span = (hi - lo) or 1.0
    pos = lambda v: max(0.0, min(100.0, (v - lo) / span * 100))
    return {"entry": pos(entry), "targets": [pos(t) for t in targets],
            "price": pos(price) if price else None}


def _px(v):
    if not v:
        return "0"
    if v < 1:
        import math
        return f"{v:.{max(4, 3 - math.floor(math.log10(v)))}f}".rstrip("0")
    out = f"{v:,.{4 if v < 100 else 2}f}".replace(",", " ")
    return out.rstrip("0").rstrip(".")


def _compact(v: float) -> str:
    for div, suf in ((1e9, " mlrd"), (1e6, " mln"), (1e3, " ming")):
        if v >= div:
            return f"{v / div:.1f}{suf}"
    return f"{v:.0f}"


def group_card(n: str) -> str:
    d = _re.sub(r"\D", "", n or "")
    return _re.sub(r"(.{4})(?=.)", r"\1 ", d) if len(d) >= 12 else (n or "").strip()


def card_brand(n: str, kind: str) -> str:
    d = _re.sub(r"\D", "", n or "")
    if _re.match(r"^(8600|5614)", d):
        return "UZCARD"
    if d.startswith("9860"):
        return "HUMO"
    if d.startswith("4"):
        return "VISA"
    if _re.match(r"^(5[1-5]|2[2-7])", d):
        return "MASTERCARD"
    return "VISA" if kind in ("visa", "visauzs") else "KARTA"


templates.env.globals.update(group_card=group_card, card_brand=card_brand, google_enabled=au.google_enabled,
                             telegram_enabled=au.telegram_enabled, GOOGLE_CLIENT_ID=au.GOOGLE_CLIENT_ID,
                             TG_BOT=au.BOT_USERNAME)
templates.env.globals.update(APP_NAME=APP_NAME, live_enabled=eng.live_enabled, paper_enabled=eng.paper_enabled, GLASS=GLASS, coin=coin, icon=icon,
                             coin_base=coin_base, ladder=ladder)
templates.env.filters.update(money=lambda v: f"{v:,.2f}".replace(",", " "), px=_px, ago=ago, compact=_compact)


def db():
    with Session() as s:
        yield s


def current_user(request: Request, s=Depends(db)) -> User | None:
    uid = request.session.get("uid")
    return s.get(User, uid) if uid else None


def require_user(request: Request, user: User | None = Depends(current_user)) -> User:
    if user is None:
        if request.url.path.startswith("/api/"):      # ilova JSON kutadi: kirish sahifasini (HTML) bekorga yuklamasin
            raise HTTPException(status_code=401, detail="Avval hisobga kiring")
        raise HTTPException(status_code=303, headers={"Location": "/login"})
    return user


def require_admin(user: User = Depends(require_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Faqat admin uchun")
    return user


def render(request: Request, name: str, user: User | None, **ctx):
    flash = request.session.pop("flash", None)
    if "plan" not in ctx:
        with Session() as s2:
            ctx["plan"] = bl.active_plan(s2, s2.get(User, user.id) if user else None)
    return templates.TemplateResponse(request, name, {"user": user, "flash": flash, **ctx})


def back(request: Request, url: str, msg: str = "", kind: str = "ok"):
    if msg:
        request.session["flash"] = {"msg": msg, "kind": kind}
    return RedirectResponse(url, status_code=303)


def _floats(text: str) -> list[float]:
    return [float(x) for x in text.replace(";", " ").replace(",", " ").split() if x.strip()]


# ------------------------------------------------------------------ umumiy
@app.get("/health")
def health():
    return {"ok": True}


_tg_health: dict = {"t": 0.0, "data": None}


@app.get("/health/telegram")
def health_telegram():
    """Kanalga xabar chiqadimi: bot huquqi tekshiriladi, xabar yuborilmaydi. Bir daqiqa keshlanadi."""
    if time.time() - _tg_health["t"] > 60:
        _tg_health.update(t=time.time(), data=autosig.telegram.status())
    d = _tg_health["data"]
    return JSONResponse(d, status_code=200 if d and d["ok"] else 503)


@app.get("/health/binance")
@app.get("/health/market")
def health_binance():
    t0 = time.time()
    try:
        price = eng.public.mark_price("BTCUSDT")
        return {"ok": True, "btc": price, "source": eng.public.source, "ms": int((time.time() - t0) * 1000),
                "top": len(eng.universe.symbols), "top_source": eng.universe.source, "errors": eng.public.errors}
    except ExchangeError as e:
        return JSONResponse({"ok": False, "error": str(e), "errors": eng.public.errors}, status_code=502)


_tick_cache: dict = {"t": 0, "data": []}


_tick_lock = __import__("threading").Lock()


def _refresh_ticks() -> None:
    if not _tick_lock.acquire(blocking=False):
        return
    try:
        rows = [r for r in eng.public.tickers_24h() if r["symbol"].endswith("USDT")]
        _tick_cache["all"] = {r["symbol"]: float(r["lastPrice"]) for r in rows if r.get("lastPrice")}
        top = set(eng.universe.get(rows))
        if top:
            rows = [r for r in rows if r["symbol"] in top]
        rows.sort(key=lambda r: float(r["quoteVolume"]), reverse=True)
        _tick_cache.update(t=time.time(), data=rows)
    except ExchangeError:
        _tick_cache["t"] = time.time() - 2   # xato bo'lsa 2 soniyadan keyin qayta urinadi
    finally:
        _tick_lock.release()


def _refresh_async() -> None:
    __import__("threading").Thread(target=_refresh_ticks, daemon=True).start()


def all_prices() -> dict[str, float]:
    """Birjadagi barcha USDT juftliklari narxi (top-200 bilan cheklanmaydi: signal har qanday tangada bo'lishi mumkin)."""
    market_rows(1)
    return dict(_tick_cache.get("all") or {})


def market_rows(limit: int = 200) -> list[dict]:
    """Top-200 (kapitalizatsiya bo'yicha) tangalar, 24 soatlik hajm tartibida. Narxlar 4 soniyada yangilanadi."""
    if time.time() - _tick_cache["t"] > 4:
        if _tick_cache["data"]:
            _refresh_async()          # sahifa kutmaydi: eski narxlar darhol, yangisi fonda olinadi
        else:
            _refresh_ticks()
    return [{"symbol": r["symbol"], "price": float(r["lastPrice"]), "change": float(r["priceChangePercent"]),
             "volume": float(r["quoteVolume"])} for r in _tick_cache["data"][:limit]]


SPA_DIR = BASE / "spa"
SPA_PATHS = {"/signals": "signals", "/premium": "premium", "/dashboard": "profile", "/login": "profile", "/signup": "profile",
             "/keys": "profile", "/markets": "signals", "/chart": "signals", "/bots": "profile"}


def spa_on() -> bool:
    """Voila uslubidagi ilova yoqilganmi (Docker image'da APEX_SPA=1; testlarda klassik sahifalar)."""
    return os.environ.get("APEX_SPA") == "1" and (SPA_DIR / "index.html").exists()


@app.middleware("http")
async def spa_redirect(request: Request, call_next):
    """Eski sahifa manzillari (bot xabarlari, saqlangan havolalar) yangi ilovaning bo'limiga olib boradi."""
    tab = SPA_PATHS.get(request.url.path)
    if tab and request.method == "GET" and spa_on() and "application/json" not in request.headers.get("accept", ""):
        q = f"?{request.url.query}" if request.url.query else ""
        return RedirectResponse(f"/#/{tab}{q}", status_code=302)
    return await call_next(request)


@app.get("/", response_class=HTMLResponse)
def home(request: Request, user=Depends(current_user), s=Depends(db)):
    if spa_on():
        # Voila uslubidagi ilova (React SPA): index.html keshlanmaydi, assets/ — abadiy keshlanadi
        return HTMLResponse((SPA_DIR / "index.html").read_text(encoding="utf-8"), headers={"Cache-Control": "no-cache"})
    if user:
        return RedirectResponse("/signals", status_code=303)
    signals = list(s.scalars(select(Signal).order_by(Signal.id.desc()).limit(6)))
    refs = {t.signal_id: t for t in s.scalars(select(Trade).where(Trade.mode == "reference",
                                                                  Trade.signal_id.in_([g.id for g in signals] or [0])))}
    return render(request, "landing.html", None, markets=market_rows(10), signals=signals, refs=refs,
                  stats=signal_stats(s))


# ------------------------------------------------------------------ auth
@app.get("/signup", response_class=HTMLResponse)
def signup_page(request: Request, user=Depends(current_user)):
    return render(request, "auth.html", user, mode="signup")


def _wants_json(request: Request) -> bool:
    return "application/json" in request.headers.get("accept", "")


def _auth_fail(request: Request, url: str, msg: str):
    if _wants_json(request):
        return JSONResponse({"ok": False, "error": msg}, status_code=400)
    return back(request, url, msg, "err")


def _auth_ok(request: Request, u: User, url: str, msg: str = ""):
    applock.start_session(request, u.id)
    if _wants_json(request):
        return JSONResponse({"ok": True, "redirect": url, "name": (u.name or u.email.split("@")[0])[:40],
                             "avatar": u.avatar or "", "initial": (u.name or u.email)[:1].upper()})
    return back(request, url, msg)


def _new_user(s, email: str, name: str, verified: bool = False, **kw) -> User:
    """verified — email egasi tasdiqlangan (Google). Parol bilan ro'yxatdan o'tishda email tekshirilmaydi, shuning uchun
    ADMIN_EMAILS dagi manzilni yozgan begona odam admin bo'lib qolmasin."""
    kw.setdefault("lang", "en")
    first = (s.scalar(select(func.count()).select_from(User)) or 0) == 0
    u = User(email=email, name=name.strip()[:80], is_admin=first or (verified and email in ADMIN_EMAILS), **kw)
    s.add(u)
    s.commit()
    return u


@app.post("/signup")
def signup(request: Request, email: str = Form(...), password: str = Form(...), name: str = Form(""),
           agree: str = Form(""), s=Depends(db)):
    email = email.strip().lower()
    if "@" not in email or len(email) > 255:
        return _auth_fail(request, "/signup", "Email noto'g'ri")
    if len(password) < 8:
        return _auth_fail(request, "/signup", "Parol kamida 8 belgi bo'lsin")
    if not agree:
        return _auth_fail(request, "/signup", "Xavf haqidagi ogohlantirishga rozilik bering")
    if s.scalar(select(User).where(User.email == email)):
        return _auth_fail(request, "/signup", "Bu email bilan hisob bor")
    u = _new_user(s, email, name, password_hash=hash_password(password))
    return _auth_ok(request, u, "/signals", "Xush kelibsiz! Bepul signallar ochiq. Premium signallar uchun obuna bo'ling.")


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request, user=Depends(current_user)):
    if user:
        return RedirectResponse("/dashboard", status_code=303)
    return render(request, "auth.html", user, mode="login")


@app.post("/login")
def login(request: Request, email: str = Form(...), password: str = Form(...), s=Depends(db)):
    if not applock.login_attempt(request, email):
        return _auth_fail(request, "/login", "Juda ko'p urinish. 15 daqiqadan keyin qayta urining.")
    u = s.scalar(select(User).where(User.email == email.strip().lower()))
    if not u or not u.password_hash or not check_password(password, u.password_hash):
        return _auth_fail(request, "/login", "Email yoki parol noto'g'ri")
    applock.login_ok(request, email)
    return _auth_ok(request, u, "/dashboard")


@app.get("/api/auth/email")
def email_check(email: str = "", s=Depends(db)):
    """Kirish kartasidagi ✓ belgisi: email formati to'g'rimi va bunday hisob bormi."""
    e = email.strip().lower()
    ok = bool(_re.fullmatch(r"[^@\s]+@[^@\s]+\.[a-z]{2,}", e))
    u = s.scalar(select(User).where(User.email == e)) if ok else None
    return {"valid": ok, "exists": bool(u)}      # ism qaytarilmaydi: email bo'yicha begona odam ismini bilib bo'lmasin


def _social_user(s, *, google: dict | None = None, tg: dict | None = None, current: int = 0) -> User:
    if google:
        u = s.scalar(select(User).where(User.google_sub == google["sub"])) or \
            s.scalar(select(User).where(User.email == google["email"]))
        if u:
            if u.google_sub is None and u.id != current:
                # Parolli hisob tasdiqlanmagan email bilan ochilgan: uni begona odam oldindan ochib qo'ygan bo'lishi mumkin.
                # Email egasi (Google tasdiqladi) kirganda eski parol, Telegram va barcha eski kirishlar bekor bo'ladi.
                u.password_hash, u.telegram_id = "", None
                s.execute(update(UserSession).where(UserSession.user_id == u.id).values(revoked=True, unlocked_at=0))
                s.execute(delete(UserSecurity).where(UserSecurity.user_id == u.id))
                s.execute(delete(UserPasskey).where(UserPasskey.user_id == u.id))
            u.google_sub = google["sub"]
            u.avatar = u.avatar or google["picture"][:500]
            u.name = u.name or google["name"][:80]
            s.commit()
            return u
        return _new_user(s, google["email"], google["name"], verified=True, google_sub=google["sub"], avatar=google["picture"][:500])
    u = s.scalar(select(User).where(User.telegram_id == tg["id"]))
    if u and tg["id"] in ADMIN_TG_IDS and not u.is_admin:
        u.is_admin = True
        s.commit()
    if u:
        if tg.get("photo") and not u.avatar:
            u.avatar = tg["photo"][:500]
            s.commit()
        return u
    u = _new_user(s, f"tg{tg['id']}@telegram.local", tg["name"] or tg.get("username") or "Telegram",
                  telegram_id=tg["id"], avatar=(tg.get("photo") or "")[:500], lang=tg.get("lang") or "en")
    if tg["id"] in ADMIN_TG_IDS and not u.is_admin:
        u.is_admin = True
        s.commit()
    return u


@app.post("/auth/google")
async def auth_google(request: Request, s=Depends(db)):
    try:
        body = await request.json()
    except ValueError:
        body = {}
    info = au.verify_google(str(body.get("credential", "")))
    if not info:
        return JSONResponse({"ok": False, "error": "Google orqali kirib bo'lmadi"}, status_code=400)
    return _auth_ok(request, _social_user(s, google=info, current=request.session.get("uid") or 0), "/dashboard")


@app.post("/auth/telegram/widget")
async def auth_tg_widget(request: Request, s=Depends(db)):
    try:
        body = await request.json()
    except ValueError:
        body = {}
    tg = au.verify_telegram_widget(body if isinstance(body, dict) else {})
    if not tg:
        return JSONResponse({"ok": False, "error": "Telegram ma'lumoti tasdiqlanmadi"}, status_code=400)
    return _auth_ok(request, _social_user(s, tg=tg), "/dashboard")


@app.post("/auth/telegram/webapp")
async def auth_tg_webapp(request: Request, s=Depends(db)):
    try:
        body = await request.json()
    except ValueError:
        body = {}
    tg = au.verify_telegram_webapp(str(body.get("initData", "")))
    if not tg:
        return JSONResponse({"ok": False, "error": "Telegram ma'lumoti tasdiqlanmadi"}, status_code=400)
    return _auth_ok(request, _social_user(s, tg=tg), "/signals")


@app.post("/me/tg-notify")
def me_tg_notify(request: Request, user=Depends(require_user), s=Depends(db)):
    u = s.get(User, user.id)
    u.tg_notify = not u.tg_notify
    s.commit()
    return back(request, "/dashboard", "Telegram xabarnomalari " + ("yoqildi" if u.tg_notify else "o'chirildi"))


@app.post("/auth/telegram/start")
def auth_tg_start():
    if not au.BOT_TOKEN or not au.BOT_USERNAME:
        return JSONResponse({"ok": False, "error": "Telegram bot sozlanmagan"}, status_code=503)
    code = au.start_login()
    return {"ok": True, "code": code, "url": f"https://t.me/{au.BOT_USERNAME}?start=login_{code}"}


@app.get("/auth/telegram/check")
def auth_tg_check(request: Request, code: str = "", s=Depends(db)):
    st = au.login_status(code)
    if st != "ok":
        return {"status": st}
    tg = au.take_login(code)
    if not tg:
        return {"status": "expired"}
    me = s.get(User, request.session.get("uid") or 0)
    shell = s.scalar(select(User).where(User.telegram_id == tg["id"]))
    if me and shell and shell.id != me.id and not me.telegram_id and shell.email.endswith("@telegram.local"):
        shell.telegram_id = None   # Mini App'da avtomatik ochilgan bo'sh hisob: Telegram asosiy hisobga ko'chadi
        s.flush()
        shell = None
    if me and not me.telegram_id and not shell:
        me.telegram_id, me.tg_notify = tg["id"], True  # kirgan foydalanuvchi Telegramni bog'ladi
        s.commit()
        if me.is_admin:  # kutib turgan cheklar darhol botga keladi
            for o in s.scalars(select(Order).where(Order.status == "review")):
                _receipt_to_admins(o.id)
        return {"status": "ok", "linked": True, "redirect": "/dashboard", "name": me.name, "initial": (me.name or me.email)[:1].upper()}
    u = _social_user(s, tg=tg)
    applock.start_session(request, u.id)
    return {"status": "ok", "redirect": "/dashboard", "name": (u.name or "Treyder")[:40], "avatar": u.avatar or "",
            "initial": (u.name or "T")[:1].upper()}


@app.post("/logout")
def logout(request: Request):
    applock.end_session(request)
    return RedirectResponse("/", status_code=303)


# ------------------------------------------------------------------ kabinet
def user_summary(s, u: User) -> dict:
    open_trades = list(s.scalars(select(Trade).where(Trade.user_id == u.id, Trade.status == "open")))
    closed = list(s.scalars(select(Trade).where(Trade.user_id == u.id, Trade.status == "closed")))
    wins = sum(1 for t in closed if t.pnl > 0)
    return {"open": len(open_trades), "locked": sum(t.margin * t.qty_open / t.qty for t in open_trades if t.qty),
            "unrealized": sum(t.unrealized for t in open_trades), "realized": sum(t.pnl for t in closed),
            "closed": len(closed), "winrate": wins / len(closed) * 100 if closed else 0.0}


@app.get("/dashboard", response_class=HTMLResponse)
def dashboard(request: Request, user=Depends(require_user), s=Depends(db)):
    trades = list(s.scalars(select(Trade).where(Trade.user_id == user.id).order_by(Trade.id.desc()).limit(50)))
    bots = list(s.scalars(select(Bot).where(Bot.user_id == user.id)))
    signals = list(s.scalars(select(Signal).order_by(Signal.id.desc()).limit(5)))
    refs = {t.signal_id: t for t in s.scalars(select(Trade).where(Trade.mode == "reference",
                                                                  Trade.signal_id.in_([g.id for g in signals] or [0])))}
    return render(request, "dashboard.html", user, trades=trades, bots=bots, signals=signals, refs=refs,
                  sm=user_summary(s, user))


@app.get("/markets", response_class=HTMLResponse)
def markets(request: Request):
    return RedirectResponse("/signals", status_code=303)   # Bozor bo'limi olib tashlangan


@app.get("/api/markets")
def api_markets():
    return market_rows(200)


def _norm_sym(symbol: str) -> str:
    symbol = _re.sub(r"[^A-Z0-9]", "", symbol.upper())[:20] or "BTCUSDT"
    return symbol if symbol.endswith("USDT") else symbol + "USDT"


@app.get("/chart", response_class=HTMLResponse)
def chart_page(request: Request, symbol: str = "BTCUSDT", tf: str = "1h", user=Depends(current_user)):
    if os.environ.get("CHART_PAGE") != "1":   # Tahlil sahifasi olib tashlangan (kod qoldi: CHART_PAGE=1 qaytaradi)
        return RedirectResponse("/signals", status_code=303)
    symbol = _norm_sym(symbol)
    tf = tf if tf in an.TFS else "1h"
    rows = market_rows(200)
    mk = next((r for r in rows if r["symbol"] == symbol), None)
    return render(request, "chart.html", user, symbol=symbol, tf=tf, tfs=an.TFS, mk=mk,
                  syms=[r["symbol"] for r in rows])


@app.get("/api/chart")
def api_chart(symbol: str = "BTCUSDT", tf: str = "1h"):
    try:
        return an.get(eng.public, _norm_sym(symbol), tf)
    except (ExchangeError, ValueError, KeyError, IndexError) as e:
        return JSONResponse({"error": f"Grafik ochilmadi: {e}"}, status_code=502)


@app.get("/api/price/{symbol}")
def api_price(symbol: str):
    try:
        return {"symbol": symbol.upper(), "price": eng.public.mark_price(symbol.upper())}
    except ExchangeError as e:
        return JSONResponse({"error": str(e)}, status_code=404)


@app.get("/trade", response_class=HTMLResponse)
def trade_page(request: Request, symbol: str = "BTCUSDT", user=Depends(require_user), s=Depends(db)):
    keys = list(s.scalars(select(ApiKey).where(ApiKey.user_id == user.id)))
    symbol = symbol.upper().strip()
    symbol = symbol if symbol.endswith("USDT") else symbol + "USDT"
    rows = market_rows(400)
    mk = next((r for r in rows if r["symbol"] == symbol), None)
    return render(request, "trade.html", user, symbol=symbol, keys=keys, mk=mk, markets=rows[:12],
                  sm=user_summary(s, user))


@app.post("/trade")
def trade_submit(request: Request, symbol: str = Form(...), side: str = Form(...), leverage: int = Form(5),
                 margin: float = Form(...), stop: float = Form(...), targets: str = Form(...),
                 mode: str = Form("live"), user=Depends(require_user), s=Depends(db)):
    url = f"/trade?symbol={symbol.upper()}"
    if mode not in ("paper", "live") or (mode == "paper" and not eng.paper_enabled()):
        return back(request, url, "Rejim noto'g'ri", "err")
    if mode == "live":                         # bu shaklda PIN yo'q va savdo kuzatilmaydi
        return back(request, url, "Real savdo faqat ilovada, PIN bilan ochiladi", "err")
    try:
        t = eng.open_trade(s, user=user, symbol=symbol, side=side.upper(), leverage=leverage, stop=stop,
                           targets=_floats(targets), mode=mode, margin=margin)
    except (eng.TradeError, ValueError) as e:
        s.rollback()
        return back(request, url, f"Pozitsiya ochilmadi: {e}", "err")
    s.commit()
    if t.status != "open":
        return back(request, "/dashboard", f"Pozitsiya ochilmadi: {t.note}", "err")
    return back(request, "/dashboard", f"{t.symbol} {t.side} ochildi @ {t.entry_price}")


@app.post("/trades/{tid}/close")
def trade_close(request: Request, tid: int, user=Depends(require_user), s=Depends(db)):
    t = s.get(Trade, tid)
    if not t or t.user_id != user.id:
        raise HTTPException(404)
    try:
        eng.close_trade(s, t)
        s.commit()
    except (ExchangeError, ValueError) as e:
        s.rollback()
        return back(request, "/dashboard", f"Yopilmadi: {e}", "err")
    return back(request, "/dashboard", f"{t.symbol} yopildi. Natija: {t.pnl:+.2f} USDT")


@app.post("/paper/reset")
def paper_reset(request: Request, user=Depends(require_user), s=Depends(db)):
    if not eng.paper_enabled():
        raise HTTPException(404)
    if s.scalar(select(func.count()).select_from(Trade).where(Trade.user_id == user.id, Trade.mode == "paper",
                                                              Trade.status == "open")):
        return back(request, "/dashboard", "Avval ochiq virtual pozitsiyalarni yoping", "err")
    user.paper_balance = 10000.0
    s.commit()
    return back(request, "/dashboard", "Virtual balans 10 000 USDT ga qaytarildi")


# ------------------------------------------------------------------ botlar
@app.get("/bots", response_class=HTMLResponse)
def bots_page(request: Request, user=Depends(require_user), s=Depends(db)):
    bots = list(s.scalars(select(Bot).where(Bot.user_id == user.id)))
    keys = list(s.scalars(select(ApiKey).where(ApiKey.user_id == user.id)))
    stats = {}
    for b in bots:
        ts = list(s.scalars(select(Trade).where(Trade.bot_id == b.id)))
        closed = [t for t in ts if t.status == "closed"]
        stats[b.id] = {"open": sum(t.status == "open" for t in ts), "closed": len(closed),
                       "pnl": sum(t.pnl for t in ts), "wins": sum(t.pnl > 0 for t in closed)}
    return render(request, "bots.html", user, bots=bots, keys=keys, stats=stats)


@app.post("/bots")
def bot_save(request: Request, bot_id: int = Form(0), name: str = Form("Signal bot"), mode: str = Form("live"),
             api_key_id: int = Form(0), size_pct: float = Form(5), leverage: int = Form(5),
             max_positions: int = Form(3), max_daily_loss_pct: float = Form(10),
             breakeven_after_tp1: str = Form(""), user=Depends(require_user), s=Depends(db)):
    if mode not in ("paper", "live") or (mode == "paper" and not eng.paper_enabled()):
        return back(request, "/bots", "Rejim noto'g'ri", "err")
    if mode == "live" and not api_key_id:
        return back(request, "/bots", "Live bot uchun API kalitni tanlang", "err")
    if not (0.5 <= size_pct <= 50 and 1 <= leverage <= eng.MAX_LEVERAGE and 1 <= max_positions <= 20
            and 1 <= max_daily_loss_pct <= 50):
        return back(request, "/bots", f"Sozlamalar chegaradan tashqari (yelka max {eng.MAX_LEVERAGE}, hajm 0.5–50%)", "err")
    key = s.get(ApiKey, api_key_id) if api_key_id else None
    if key and key.user_id != user.id:
        raise HTTPException(404)
    b = s.get(Bot, bot_id) if bot_id else Bot(user_id=user.id)
    if b.user_id != user.id:
        raise HTTPException(404)
    merged = None
    if b.copy_set:                             # ilovadagi usta bilan bir xil raqam va bir xil chegaralar qolsin
        try:
            merged = copyset.clean({**b.copy_set, "sizePct": size_pct, "leverage": leverage, "maxPositions": max_positions,
                                    "dailyLossPct": max_daily_loss_pct, "breakeven": bool(breakeven_after_tp1)}, eng.MAX_LEVERAGE)
        except copyset.CopyError as e:
            return back(request, "/bots", str(e), "err")
    b.name, b.mode, b.api_key_id = name.strip()[:60] or "Signal bot", mode, key.id if key else None
    b.size_pct, b.leverage, b.max_positions, b.max_daily_loss_pct = size_pct, leverage, max_positions, max_daily_loss_pct
    b.breakeven_after_tp1 = bool(breakeven_after_tp1)
    if merged:
        b.copy_set = merged
    s.add(b)
    s.commit()
    return back(request, "/bots", "Bot saqlandi")


@app.post("/bots/{bid}/toggle")
def bot_toggle(request: Request, bid: int, user=Depends(require_user), s=Depends(db)):
    b = s.get(Bot, bid)
    if not b or b.user_id != user.id:
        raise HTTPException(404)
    b.active = not b.active
    journal.add(s, user.id, "resume" if b.active else "pause", "Avto-savdo yoqildi" if b.active else "Avto-savdo pauza qilindi")
    s.commit()
    return back(request, "/bots", "Bot yoqildi" if b.active else "Bot to'xtatildi")


@app.post("/bots/{bid}/delete")
def bot_delete(request: Request, bid: int, user=Depends(require_user), s=Depends(db)):
    b = s.get(Bot, bid)
    if not b or b.user_id != user.id:
        raise HTTPException(404)
    if s.scalar(select(func.count()).select_from(Trade).where(Trade.bot_id == bid, Trade.status == "open")):
        return back(request, "/bots", "Botning ochiq pozitsiyalari bor — avval ularni yoping", "err")
    b.active = False  # tarix saqlanadi: bot faqat o'chiriladi
    b.name = (b.name + " (arxiv)")[:60]
    s.commit()
    return back(request, "/bots", "Bot arxivlandi")


# ------------------------------------------------------------------ API kalitlar
@app.get("/keys", response_class=HTMLResponse)
def keys_page(request: Request, user=Depends(require_user), s=Depends(db)):
    keys = list(s.scalars(select(ApiKey).where(ApiKey.user_id == user.id)))
    return render(request, "keys.html", user, keys=keys)


_bal_cache: dict[int, tuple[float, dict]] = {}
_pf_cache: dict[tuple[int, int], tuple[float, dict]] = {}


def _own_key(s, user) -> ApiKey | None:
    return s.scalar(select(ApiKey).where(ApiKey.user_id == user.id).order_by(ApiKey.testnet, ApiKey.id.desc()))


def _key_client(k: ApiKey) -> Binance:
    x = Binance(decrypt(k.key_enc), decrypt(k.secret_enc), testnet=k.testnet)
    x.sync_time()
    return x


@app.get("/api/balance")
def api_balance(user=Depends(require_user), s=Depends(db)):
    hit = _bal_cache.get(user.id)
    if hit and time.time() - hit[0] < 15:
        return hit[1]
    k = _own_key(s, user)
    if not k:
        return {"ok": False, "connected": False}
    try:
        x = _key_client(k)
        sm = x.summary()
        pos = [{"symbol": p["symbol"], "side": "LONG" if float(p["positionAmt"]) > 0 else "SHORT",
                "amt": abs(float(p["positionAmt"])), "entry": float(p["entryPrice"]), "mark": float(p["markPrice"]),
                "pnl": float(p["unRealizedProfit"]), "lev": int(float(p.get("leverage", 1) or 1))} for p in x.positions()]
    except (ExchangeError, ValueError) as e:
        return JSONResponse({"ok": False, "connected": True, "error": journal.explain(e)}, status_code=502)
    equity = sm["wallet"] + sm["upnl"]
    data = {"ok": True, "connected": True, "testnet": k.testnet, "label": k.label, **sm,
            "equity": equity, "positions": pos, "exposure": pf.exposure(pos, equity)}
    _bal_cache[user.id] = (time.time(), data)
    return data


PF_TTL, PF_FAIL_TTL, PF_CACHE = 300, 60, 200
_pf_busy: set[tuple[int, int]] = set()
_pf_lock = threading.Lock()


def _pf_error(msg: str) -> JSONResponse:
    return JSONResponse({"ok": False, "connected": True, "error": msg[:200]}, status_code=502)


def forget_key(s, user_id: int, key_id: int) -> None:
    """Kalit o'chirilganda eski hisobning keshi va o'lchovlari ham ketadi."""
    _bal_cache.pop(user_id, None)
    _pf_cache.pop((user_id, key_id), None)
    s.execute(delete(EquitySnap).where(EquitySnap.user_id == user_id, EquitySnap.key_id == key_id))


@app.get("/api/portfolio")
def api_portfolio(user=Depends(require_user), s=Depends(db)):
    """Realized PnL (davrlar, kunlar) va hisob tarixi. Binance'dan 5 daqiqada bir marta, bitta so'rov bilan o'qiladi."""
    k = _own_key(s, user)
    if not k:
        return {"ok": False, "connected": False}
    uid, kid = user.id, k.id
    slot = (uid, kid)
    hit = _pf_cache.get(slot)
    if hit and time.time() - hit[0] < (PF_TTL if hit[1]["ok"] else PF_FAIL_TTL):
        return hit[1] if hit[1]["ok"] else _pf_error(hit[1]["error"])
    with _pf_lock:
        busy = slot in _pf_busy
        _pf_busy.add(slot)
    if busy:                                   # shu hisob uchun so'rov allaqachon ketgan
        return hit[1] if hit and hit[1]["ok"] else _pf_error("yangilanmoqda")
    try:
        testnet = k.testnet
        s.expunge(k)
        s.rollback()                           # Binance javobini kutayotganda DB ulanishi band turmaydi
        now_ms = int(time.time() * 1000)
        try:
            if pf.limiter.paused():
                raise ExchangeError("BUSY", "birozdan keyin yangilanadi")
            x = _key_client(k)
            sm = x.summary()
            rows, complete = pf.fetch_income(x, now_ms)
        except (ExchangeError, ValueError) as e:
            if isinstance(e, ExchangeError):
                pf.limiter.seen(e)
            _pf_store(slot, {"ok": False, "error": str(e)[:200]})
            return _pf_error(str(e))
        try:                                   # bir soatda ikki o'lchov to'qnashsa — ikkinchisi shunchaki yozilmaydi
            pf.record(s, uid, kid, sm)
            s.commit()
        except IntegrityError:
            s.rollback()
        data = {"ok": True, "connected": True, "testnet": testnet, "at": now_ms,
                **pf.summarize(rows, sm["wallet"], now_ms, complete=complete), "equity": pf.history(s, uid, kid),
                "trades": pf.analytics(rows, now_ms)}
        _pf_store(slot, data)
        return data
    finally:
        with _pf_lock:
            _pf_busy.discard(slot)


def _pf_store(slot: tuple[int, int], data: dict) -> None:
    t = time.time()
    for old in [k for k, (at, _) in list(_pf_cache.items()) if t - at > PF_TTL]:
        _pf_cache.pop(old, None)
    if len(_pf_cache) >= PF_CACHE:
        _pf_cache.pop(min(_pf_cache, key=lambda k: _pf_cache[k][0]), None)
    _pf_cache[slot] = (t, data)


@app.post("/keys")
def key_add(request: Request, label: str = Form("Binance"), api_key: str = Form(...), api_secret: str = Form(...),
            testnet: str = Form(""), user=Depends(require_user), s=Depends(db)):
    api_key, api_secret, is_test = keycheck.clean(api_key), keycheck.clean(api_secret), bool(testnet)
    try:
        seen = keycheck.verify(Binance, user.id, api_key, api_secret, is_test)
    except keycheck.Refused as e:
        return back(request, "/keys", str(e), "err")
    keycheck.store(s, user.id, api_key, api_secret, label, is_test)
    s.commit()
    return back(request, "/keys", f"Kalit ulandi. Futures balansi: {seen['balance']:.2f} USDT")


@app.post("/keys/{kid}/delete")
def key_delete(request: Request, kid: int, user=Depends(require_user), s=Depends(db)):
    k = s.get(ApiKey, kid)
    if not k or k.user_id != user.id:
        raise HTTPException(404)
    if s.scalar(select(func.count()).select_from(Bot).where(Bot.api_key_id == kid, Bot.active.is_(True))):
        return back(request, "/keys", "Bu kalit faol botda ishlatilmoqda — avval botni to'xtating", "err")
    for b in s.scalars(select(Bot).where(Bot.api_key_id == kid)):
        b.api_key_id = None
    forget_key(s, user.id, k.id)
    s.delete(k)  # foydalanuvchi o'z kalitini olib tashlashi kerak bo'ladi (xavfsizlik)
    s.commit()
    return back(request, "/keys", "Kalit olib tashlandi. Binance'da ham uni o'chirib qo'ying.")


# ------------------------------------------------------------------ signallar
def signal_stats(s) -> dict:
    closed = list(s.scalars(select(Signal).where(Signal.closed.is_not(None))))
    wins = sum(1 for x in closed if x.status.startswith("tp"))
    return {"total": s.scalar(select(func.count()).select_from(Signal)) or 0, "closed": len(closed),
            "winrate": wins / len(closed) * 100 if closed else 0.0,
            "avg": sum(x.result_pct for x in closed) / len(closed) if closed else 0.0}


@app.get("/signals", response_class=HTMLResponse)
def signals_page(request: Request, user=Depends(current_user), s=Depends(db)):
    sigs = list(s.scalars(select(Signal).order_by(Signal.id.desc()).limit(100)))
    refs = {t.signal_id: t for t in s.scalars(select(Trade).where(Trade.mode == "reference",
                                                                  Trade.signal_id.in_([g.id for g in sigs] or [0])))}
    return render(request, "signals.html", user, signals=sigs, refs=refs, stats=signal_stats(s))


PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")


def _tg_signal(s, sig: Signal) -> None:
    """Telegram bilan bog'langan foydalanuvchilarga signal (Premium signal faqat obunachilarga)."""
    users = list(s.scalars(select(User).where(User.telegram_id.is_not(None), User.tg_notify.is_(True))))
    ids = [u.telegram_id for u in users if not sig.premium or bl.is_premium(s, u)]
    text = autosig.signal_text(sig, autosig.config())
    # Botda havola o'rniga Mini App tugmasi chiqadi (send_many qo'shadi).
    text = "\n".join(ln for ln in text.split("\n") if not ln.startswith("📲 http")).rstrip()
    # Rasm oqimda chiziladi: baza obyekti o'rniga nusxa beriladi (sessiya yopilgan bo'lishi mumkin).
    snap = SimpleNamespace(**{k: getattr(sig, k) for k in ("id", "symbol", "side", "entry", "targets", "stop", "leverage", "note", "premium", "status", "result_pct", "created", "closed")})
    card = lru_cache(maxsize=4)(lambda lang: sigcard.make(snap, lang, auto=snap.note.startswith(autosig.AUTO_MARK)))
    au.send_many(ids, text + "\n\n🔕 O'chirish: /stop", card=card)


def _tg_notify(tg_id: int, on: bool) -> None:
    with Session() as s:
        u = s.scalar(select(User).where(User.telegram_id == tg_id))
        if u:
            u.tg_notify = on
            s.commit()


au.on_notify = _tg_notify


def _langs_of(tg_ids: list[int]) -> dict[int, str]:
    with Session() as s:
        rows = s.execute(select(User.telegram_id, User.lang).where(User.telegram_id.in_(tg_ids))).all()
    return {t: (lang or "uz") for t, lang in rows}


au.langs_of = _langs_of

PROVIDER_LABEL = {"card": "Uzcard/Humo", "visauzs": "Visa (so'm)", "visa": "Visa/Mastercard ($)",
                  "usdt_trc20": "USDT · TRC20 (Tron)", "usdt_bep20": "USDT · BEP20 (BNB Chain)"}


def _admin_tg_ids(s) -> list[int]:
    ids = {u.telegram_id for u in s.scalars(select(User).where(User.is_admin.is_(True), User.telegram_id.is_not(None)))}
    return sorted(ids | ADMIN_TG_IDS)


def _receipt_to_admins(oid: int) -> None:
    """Yangi chekni Telegram bilan ulangan adminlarga rasm/PDF va «Tasdiqlash / Rad etish» tugmalari bilan yuboradi."""
    if not au.BOT_TOKEN:
        return

    def run():
        import time as _t
        for _ in range(10):  # chek yaratilgan tranzaksiya commit bo'lishini kutish
            with Session() as s0:
                if s0.get(Receipt, oid):
                    break
            _t.sleep(1)
        with Session() as s:
            o, r = s.get(Order, oid), s.get(Receipt, oid)
            ids = _admin_tg_ids(s)
            if not o or not r or not ids:
                return
            plan = bl.PLANS.get(o.plan, {}).get("label", o.plan)
            who = o.user.name or o.user.email
            if o.user.email.endswith("@telegram.local") and o.user.telegram_id:
                who += f" (tg id {o.user.telegram_id})"
            caption = (f"🧾 Yangi chek #{o.id}\n⭐ {plan} · ${o.amount_usd:g} · {o.amount_uzs:,} so'm\n"
                       f"💳 {PROVIDER_LABEL.get(o.provider, o.provider)}\n👤 {who}").replace(",", " ")
            head, _, b64 = r.data.partition(",")
            mime = head[5:].split(";")[0] or "image/jpeg"
            try:
                blob = _b64.b64decode(b64)
            except ValueError:
                blob = b""
        kb = {"inline_keyboard": [[{"text": "✅ Tasdiqlash", "callback_data": f"ord:a:{oid}"},
                                   {"text": "❌ Rad etish", "callback_data": f"ord:r:{oid}"}]]}
        for cid in ids:
            try:
                if mime.startswith("image/") and blob:
                    au._tg_file("sendPhoto", "photo", "chek." + mime.split("/")[1], blob, mime, chat_id=cid, caption=caption, reply_markup=kb)
                else:
                    au._tg_file("sendDocument", "document", "chek.pdf", blob, mime, chat_id=cid, caption=caption, reply_markup=kb)
            except Exception as e:  # noqa: BLE001
                logging.getLogger("apex").warning("chek adminga yuborilmadi: %s", e)
    import threading
    threading.Thread(target=run, daemon=True, name="receipt").start()


def _order_from_tg(tg_id: int, oid: int, approve: bool) -> str | None:
    with Session() as s:
        if tg_id not in _admin_tg_ids(s):
            return None
        o = s.get(Order, oid)
        ok = bl.decide_order(s, oid, approve)
        s.commit()
        if not ok:
            return "ℹ️ Allaqachon ko'rib chiqilgan"
        if o and o.user.telegram_id:
            au.send_many([o.user.telegram_id], "⭐ To'lovingiz tasdiqlandi! Premium yoqildi." if approve
                         else "❌ To'lov cheki tasdiqlanmadi. Savol bo'lsa — shu botga yozing")
        return "✅ Tasdiqlandi — Premium yoqildi" if approve else "❌ Rad etildi"


def _is_admin_tg(tg_id: int) -> bool:
    with Session() as s:
        return tg_id in _admin_tg_ids(s)


def _settings_info(tg_id: int) -> tuple[bool, bool]:
    with Session() as s:
        u = s.scalar(select(User).where(User.telegram_id == tg_id))
        return (True, bool(u.tg_notify)) if u else (False, False)


def _admin_summary(tg_id: int) -> str | None:
    with Session() as s:
        if tg_id not in _admin_tg_ids(s):
            return None
        users = s.scalar(select(func.count()).select_from(User)) or 0
        tg_users = s.scalar(select(func.count()).select_from(User).where(User.telegram_id.is_not(None))) or 0
        premium = sum(1 for u in s.scalars(select(User)) if not u.is_admin and bl.is_premium(s, u))
        review = s.scalar(select(func.count()).select_from(Order).where(Order.status == "review")) or 0
        revenue = s.scalar(select(func.coalesce(func.sum(Order.amount_usd), 0.0)).where(Order.status == "paid")) or 0.0
        sigs = s.scalar(select(func.count()).select_from(Signal)) or 0
        open_s = s.scalar(select(func.count()).select_from(Signal).where(Signal.closed.is_(None))) or 0
    return (f"🛠 Admin panel\n\n👥 Foydalanuvchilar: {users} (Telegram: {tg_users})\n⭐ Premium: {premium}\n"
            f"🧾 Kutilayotgan cheklar: {review}\n💰 Tushum: ${revenue:,.0f}\n📊 Signallar: {sigs} (ochiq: {open_s})").replace(",", " ")


def _resend_receipts(tg_id: int) -> int | None:
    with Session() as s:
        if tg_id not in _admin_tg_ids(s):
            return None
        ids = [o.id for o in s.scalars(select(Order).where(Order.status == "review").order_by(Order.id))]
    for oid in ids:
        _receipt_to_admins(oid)
    return len(ids)


au.settings_info = _settings_info
au.admin_summary = _admin_summary
au.resend_receipts = _resend_receipts
bl.receipt_hook = _receipt_to_admins
au.on_order = _order_from_tg
au.is_admin_tg = _is_admin_tg


def _support_admins() -> list[int]:
    with Session() as s:
        return _admin_tg_ids(s)


au.admin_chats = _support_admins


# ---------------------------------------------------------------- admin Telegram'da signal beradi
from . import manual as mn  # noqa: E402

_PENDING: dict[str, tuple[float, "mn.Parsed"]] = {}


def _manual_plan(s, p):
    rules = eng.public.rules(p.symbol)
    if rules is None:
        raise mn.ManualError(f"{p.symbol} Binance Futures'da topilmadi")
    price = eng.public.mark_price(p.symbol)
    pl = mn.plan(p, price, float(rules.tick) if getattr(rules, "tick", None) else None, eng.MAX_LEVERAGE)
    eng.validate(pl.side, price, pl.stop, list(pl.targets), pl.leverage)
    return pl


def _admin_signal(tg_id: int, text: str):
    if not _is_admin_tg(tg_id) or not mn.looks_like_signal(text):
        return None
    try:
        p = mn.parse(text)
    except (mn.ManualError, ValueError) as e:
        return f"⚠️ Signal qabul qilinmadi: {e}", None
    return _preview(p)


def _admin_signal_photo(tg_id: int, caption: str, file_id: str):
    """Rasmli qisqa signal: juftlik va narx skrinshotdan (OCR), TP lar stop masofasining 1/2/3 barobari."""
    if not _is_admin_tg(tg_id) or not mn.looks_like_open(caption):
        return None
    from . import ocr
    try:
        data = au.download_file(file_id)
        p, err = None, None
        for psm in ocr.PSM_RETRY:
            try:
                p = mn.parse_open(caption, ocr.image_text(data, psm=psm) if psm else ocr.image_text(data))
                break
            except (mn.ManualError, ValueError) as e:
                err = e
        if p is None:
            raise err or mn.ManualError("rasm o'qilmadi")
    except (mn.ManualError, ocr.OcrError, RuntimeError, OSError, ValueError) as e:
        return f"⚠️ Rasmli signal qabul qilinmadi: {e}\nRasm aniq bo'lsin (juftlik nomi va narx ko'rinsin) yoki signalni matn bilan yuboring.", None
    return _preview(p, note="📸 Juftlik va narx rasmdan o'qildi · TP: stop masofasining " + "/".join(f"{k:g}" for k in mn.TP_R) + " barobari")


def _preview(p, note: str = ""):
    try:
        with Session() as s:
            pl = _manual_plan(s, p)
            bots = s.scalar(select(func.count()).select_from(Bot).where(Bot.active.is_(True))) or 0
    except (mn.ManualError, eng.TradeError, ExchangeError, ValueError) as e:
        return f"⚠️ Signal qabul qilinmadi: {e}", None
    tok = secrets.token_hex(4)
    now_ts = time.time()
    for k in [k for k, (t, _) in _PENDING.items() if now_ts - t > 900]:
        _PENDING.pop(k, None)
    _PENDING[tok] = (now_ts, p)
    kb = {"inline_keyboard": [[{"text": "✅ E'lon qilish va savdoga kirish", "callback_data": f"msig:ok:{tok}"}],
                              [{"text": "❌ Bekor qilish", "callback_data": f"msig:no:{tok}"}]]}
    return mn.preview_text(pl, bots) + (f"\n\n{note}" if note else ""), kb


def _admin_signal_confirm(tg_id: int, tok: str, ok: bool) -> str | None:
    if not _is_admin_tg(tg_id):
        return None
    item = _PENDING.pop(tok, None)
    if not ok:
        return "❌ Bekor qilindi."
    if item is None or time.time() - item[0] > 900:
        return "⏱ Muddati o'tdi (15 daqiqa). Signalni qayta yuboring."
    with Session() as s:
        try:
            pl = _manual_plan(s, item[1])   # narx o'zgargan bo'lishi mumkin — qayta tekshiriladi
        except (mn.ManualError, eng.TradeError, ExchangeError, ValueError) as e:
            return f"⚠️ E'lon qilinmadi: {e}"
        cfg = autosig.config()
        sig = Signal(symbol=pl.symbol, side=pl.side, entry=pl.price, targets=list(pl.targets), stop=pl.stop,
                     leverage=pl.leverage, note="✍️ Muallif signali", premium=cfg["premium"])
        s.add(sig)
        s.flush()
        try:
            res = eng.broadcast_signal(s, sig, risk_pct=mn.RISK_PCT or None, cap_leverage=True,
                                       size_pct=None if mn.RISK_PCT else mn.SIZE_PCT)
        except eng.TradeError as e:
            s.rollback()
            return f"⚠️ E'lon qilinmadi: {e}"
        s.commit()
        _tg_signal(s, sig)
        out = f"✅ Signal #{sig.id} e'lon qilindi · {pl.leverage}x · {res['opened']} ta botda savdo ochildi."
        if res["skipped"]:
            out += "\nO'tkazib yuborildi: " + "; ".join(res["skipped"][:5])
        return out


au.on_admin_signal = _admin_signal
au.on_admin_signal_confirm = _admin_signal_confirm
au.on_admin_signal_photo = _admin_signal_photo


@app.post("/admin/signals")
def signal_publish(request: Request, symbol: str = Form(...), side: str = Form(...), entry: float = Form(0),
                   targets: str = Form(...), stop: float = Form(...), leverage: int = Form(5), note: str = Form(""),
                   premium: str = Form(""), user=Depends(require_admin), s=Depends(db)):
    symbol = symbol.upper().strip()
    symbol = symbol if symbol.endswith("USDT") else symbol + "USDT"
    try:
        tg = _floats(targets)
        price = eng.public.mark_price(symbol)
        tg = eng.validate(side.upper(), price, stop, tg, leverage)
    except (eng.TradeError, ValueError, ExchangeError) as e:
        return back(request, "/signals", f"Signal e'lon qilinmadi: {e}", "err")
    sig = Signal(symbol=symbol, side=side.upper(), entry=entry or price, targets=tg, stop=stop,
                 leverage=leverage, note=note.strip()[:1000], premium=bool(premium))
    s.add(sig)
    s.flush()
    try:
        res = eng.broadcast_signal(s, sig)
    except eng.TradeError as e:
        s.rollback()
        return back(request, "/signals", f"Signal e'lon qilinmadi: {e}", "err")
    s.commit()
    _tg_signal(s, sig)
    msg = f"{'Premium' if sig.premium else 'Bepul'} signal e'lon qilindi. {res['opened']} ta botda ochildi."
    if res["skipped"]:
        msg += " O'tkazib yuborildi: " + "; ".join(res["skipped"][:5])
    return back(request, "/signals", msg)


@app.post("/admin/signals/{sid}/close")
def signal_close(request: Request, sid: int, user=Depends(require_admin), s=Depends(db)):
    sig = s.get(Signal, sid)
    if not sig:
        raise HTTPException(404)
    errors = eng.close_signal(s, sig)
    s.commit()
    return back(request, "/signals", "Signal yopildi" + (f" (xatolar: {'; '.join(errors[:3])})" if errors else ""))


@app.get("/admin/dashboard", response_class=HTMLResponse)
def admin_dashboard_page():
    """Uch ilova (Apexory, Voila, Go Topic) statistikasi. Sahifada ma'lumot yo'q — u faqat admin uchun ochiq
    /api/admin/dashboard'dan olinadi (sessiya yoki Telegram Mini App initData). Shuning uchun sahifa o'zi ochiq:
    bot ichida (sessiyasiz) ham yuklanadi."""
    return HTMLResponse((BASE / "templates" / "admin_dashboard.html").read_text(encoding="utf-8"), headers={"Cache-Control": "no-cache"})


@app.get("/admin", response_class=HTMLResponse)
def admin_page(request: Request, user=Depends(require_admin), s=Depends(db)):
    users = list(s.scalars(select(User).order_by(User.id.desc()).limit(200)))
    counts = {"users": len(users), "bots": s.scalar(select(func.count()).select_from(Bot).where(Bot.active.is_(True))),
              "open": s.scalar(select(func.count()).select_from(Trade).where(Trade.status == "open", Trade.user_id.is_not(None)))}
    review = list(s.scalars(select(Order).where(Order.status == "review").order_by(Order.id.desc()).limit(100)))
    paid = list(s.scalars(select(Order).where(Order.status == "paid").order_by(Order.id.desc()).limit(30)))
    counts["premium"] = sum(1 for u in users if bl.is_premium(s, u) and not u.is_admin)
    counts["revenue"] = s.scalar(select(func.coalesce(func.sum(Order.amount_usd), 0.0)).where(Order.status == "paid")) or 0.0
    return render(request, "admin.html", user, users=users, counts=counts, review=review, paid=paid, plans=bl.PLANS)


# ------------------------------------------------------------------ Premium obuna va to'lovlar
SIM_START_USD = 100.0
SIM_SIZE_PCT = 10.0  # egasi 2026-12-21: har signalga balansning 10% i marja


def sim_start(s, closed: list) -> dict:
    """«Ilova ishga tushgandan beri $100 bilan boshlanganda» taxminiy hisobi (egasi 2026-12-21).

    Faqat bazadagi HAQIQIY yopilgan signallar natijasidan: har signalga o'sha paytdagi balansning SIM_SIZE_PCT % i
    marja qilinadi, natija (result_pct — yelka bilan, marjaga nisbatan, komissiya ayirilgan) yopilish tartibida
    qo'shilib boradi. Bir vaqtda ochiq pozitsiyalar va slippage hisobga olinmaydi — bu kafolat emas, ko'rsatkich."""
    first = s.scalar(select(func.min(Signal.created)))
    bal = SIM_START_USD
    low = bal
    for g in closed:
        bal *= 1 + SIM_SIZE_PCT / 100 * (g.result_pct or 0.0) / 100
        bal = max(bal, 0.0)
        low = min(low, bal)
    ms = lambda t: int((t.replace(tzinfo=_tz.utc) if t.tzinfo is None else t).timestamp() * 1000) if t else None  # noqa: E731
    return {"start": SIM_START_USD, "since": ms(first), "value": round(bal, 2),
            "pct": round((bal / SIM_START_USD - 1) * 100, 1), "low": round(low, 2),
            "n": len(closed), "sizePct": SIM_SIZE_PCT}


def premium_stats(s, user: User) -> dict:
    """Premium foydalanuvchi uchun: signallar natijasi (davrlar bo'yicha, PnL) va o'z savdolari."""
    from datetime import timedelta
    closed = list(s.scalars(select(Signal).where(Signal.closed.is_not(None)).order_by(Signal.closed)))
    nowt = _dt.now(_tz.utc)

    def aware(t):
        return t.replace(tzinfo=_tz.utc) if t.tzinfo is None else t

    def period(days):
        rows = [g for g in closed if days is None or aware(g.closed) >= nowt - timedelta(days=days)]
        w = [g for g in rows if g.result_pct > 0.0001]
        lo = [g for g in rows if g.result_pct < -0.0001]
        tot = sum(g.result_pct for g in rows)
        return {"n": len(rows), "w": len(w), "l": len(lo), "wr": round(len(w) / len(rows) * 100) if rows else 0,
                "sum": round(tot, 1), "usd": round(tot * 20 / 100, 2),   # har signalga $20 marja bilan (egasi 2026-12-21)
                "best": round(max((g.result_pct for g in rows), default=0), 1),
                "worst": round(min((g.result_pct for g in rows), default=0), 1)}
    eq, cur = [], 0.0
    for g in closed[-60:]:
        cur += g.result_pct
        eq.append(round(cur, 2))
    pts = ""
    if len(eq) > 1:
        lo_, hi_ = min(eq + [0]), max(eq + [0])
        span = (hi_ - lo_) or 1
        pts = " ".join(f"{i / (len(eq) - 1) * 300:.1f},{80 - (v - lo_) / span * 76 - 2:.1f}" for i, v in enumerate(eq))
    months: dict[str, list] = {}
    for g in closed:
        months.setdefault(aware(g.closed).astimezone(pf.TZ).strftime("%Y-%m"), []).append(g.result_pct)
    month_rows = [{"m": k, "n": len(v), "w": sum(1 for x in v if x > 0.0001), "sum": round(sum(v), 1),
                   "wr": round(sum(1 for x in v if x > 0.0001) / len(v) * 100)} for k, v in sorted(months.items())[-6:]]
    days: dict[str, list] = {}                  # yopilgan kuni (Toshkent) → natijalar: taqvim uchun
    for g in closed:
        days.setdefault(aware(g.closed).astimezone(pf.TZ).strftime("%Y-%m-%d"), []).append(g.result_pct)
    day_rows = [{"d": k, "n": len(v), "w": sum(1 for x in v if x > 0.0001), "net": round(sum(v), 1)} for k, v in sorted(days.items())[-400:]]
    dist = {"tp1": 0, "tp2": 0, "tp3": 0, "stop": 0, "be": 0}
    for g in closed:
        tp = int(g.status[2:]) if g.status.startswith("tp") and g.status[2:].isdigit() else 0
        if tp:
            dist[f"tp{min(tp, 3)}"] += 1
        elif g.result_pct < -0.0001:
            dist["stop"] += 1
        else:
            dist["be"] += 1
    return {"periods": {"day": period(1), "week": period(7), "month": period(30), "all": period(None)},
            "months": month_rows, "days": day_rows, "dist": dist, "sim": sim_start(s, closed),
            "recent": list(reversed(closed[-8:])), "spark": pts, "spark_up": (eq[-1] if eq else 0) >= 0,
            "open": s.scalar(select(func.count()).select_from(Signal).where(Signal.closed.is_(None))) or 0,
            "mine": user_summary(s, user)}


@app.get("/premium", response_class=HTMLResponse)
def premium_page(request: Request, paid: int = 0, user=Depends(current_user), s=Depends(db)):
    order = s.get(Order, paid) if paid and user else None
    if order and order.user_id != user.id:
        order = None
    mine = list(s.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.id.desc()).limit(5))) if user else []
    pstats = premium_stats(s, user) if user and bl.is_premium(s, user) and request.query_params.get("buy") != "1" else None
    return render(request, "premium.html", user, billing=bl.plans_payload(), order=order, orders=mine, plans=bl.PLANS, pstats=pstats,
                  paynet_link=bl.paynet_link(order) if order is not None and order.provider == "paynet" else "",
                  paynet_stores={"ios": bl.PAYNET_APP_STORE, "android": bl.PAYNET_PLAY_STORE})


@app.post("/premium/order")
def premium_order(request: Request, plan: str = Form(...), provider: str = Form(...), user=Depends(require_user), s=Depends(db)):
    try:
        _, url = bl.create_order(s, user, plan, provider, str(request.base_url))
    except bl.BillingError as e:
        s.rollback()
        return back(request, "/premium", str(e), "err")
    s.commit()
    return RedirectResponse(url, status_code=303)


@app.post("/premium/card")
async def premium_card(request: Request, plan: str = Form(...), kind: str = Form("card"), receipt: UploadFile = File(...),
                       user=Depends(require_user), s=Depends(db)):
    data = await receipt.read(3_000_001)
    mime = (receipt.content_type or "").lower()
    if len(data) > 3_000_000 or not data:
        return back(request, "/premium", "Chek 3 MB gacha bo'lsin", "err")
    import base64 as b64
    uri = f"data:{mime};base64,{b64.b64encode(data).decode()}"
    try:
        o = bl.create_card_order(s, user, plan, uri, kind)
    except bl.BillingError as e:
        s.rollback()
        return back(request, "/premium", str(e), "err")
    s.commit()
    return back(request, f"/premium?paid={o.id}", "Chek yuborildi. Admin tekshirgach, Premium avtomatik yoqiladi.")


@app.get("/admin/receipts/{oid}")
def receipt_view(oid: int, user=Depends(require_admin), s=Depends(db)):
    r = s.get(Receipt, oid)
    if not r:
        raise HTTPException(404)
    head, b64data = r.data.split(",", 1)
    import base64 as b64
    from fastapi.responses import Response
    return Response(b64.b64decode(b64data), media_type=head[5:].split(";")[0],
                    headers={"Content-Security-Policy": "default-src 'none'; img-src 'self' data:", "X-Content-Type-Options": "nosniff"})


@app.post("/admin/orders/{oid}/{decision}")
def order_decide(request: Request, oid: int, decision: str, user=Depends(require_admin), s=Depends(db)):
    if decision not in ("approve", "reject"):
        raise HTTPException(404)
    ok = bl.decide_order(s, oid, decision == "approve")
    s.commit()
    if not ok:
        return back(request, "/admin", "Buyurtma topilmadi yoki allaqachon ko'rib chiqilgan", "err")
    return back(request, "/admin", f"#{oid} {'tasdiqlandi — Premium yoqildi' if decision == 'approve' else 'rad etildi'}")


@app.post("/api/billing/payme")
async def payme_endpoint(request: Request, s=Depends(db)):
    try:
        body = await request.json()
    except ValueError:
        body = {}
    rid = body.get("id") if isinstance(body, dict) else None
    if not bl.payme_authorized(request.headers.get("authorization")):
        return JSONResponse({"id": rid, "error": bl.PAYME_AUTH_ERROR})
    try:
        out = bl.payme(s, str(body.get("method", "")), body.get("params") or {})
        s.commit()
    except Exception:  # noqa: BLE001
        s.rollback()
        logging.getLogger("apex").exception("payme")
        out = {"error": bl.PAYME_INTERNAL_ERROR}
    return JSONResponse({"id": rid, **out})


async def _click(request: Request, s, action: int):
    form = await request.form()
    out = bl.click(s, {k: str(v) for k, v in form.items()}, action)
    s.commit()
    return JSONResponse(out)


@app.post("/api/billing/click/prepare")
async def click_prepare(request: Request, s=Depends(db)):
    return await _click(request, s, 0)


@app.post("/api/billing/click/complete")
async def click_complete(request: Request, s=Depends(db)):
    return await _click(request, s, 1)


@app.post("/api/billing/paynet")
@app.post("/uws")
async def paynet_endpoint(request: Request, s=Depends(db)):
    """Paynet UWS: Basic Auth (xato bo'lsa HTTP 401, tanasiz), faqat Paynet IP'laridan."""
    ip = netguard.client_ip(request)      # X-Forwarded-For'ni so'rov yuborgan o'zi yozishi mumkin
    if not bl.paynet_ip_ok(ip):
        return JSONResponse({"jsonrpc": "2.0", "id": None, "error": {"code": 601, "message": "Access denied"}}, status_code=403)
    if not bl.paynet_authorized(request.headers.get("authorization")):
        from fastapi.responses import Response
        return Response(status_code=401)
    try:
        body = await request.json()
    except ValueError:
        return JSONResponse({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
    if not isinstance(body, dict) or "method" not in body:
        return JSONResponse({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid request"}})
    rid = body.get("id")
    try:
        out = bl.paynet(s, str(body.get("method")), body.get("params") or {})
        s.commit()
    except Exception:  # noqa: BLE001
        s.rollback()
        logging.getLogger("apex").exception("paynet")
        out = {"error": {"code": 102, "message": "System error"}}
    return JSONResponse({"jsonrpc": "2.0", "id": rid, **out})


@app.exception_handler(403)
async def forbidden(request: Request, exc):
    return HTMLResponse("<h1>403</h1><p>Ruxsat yo'q.</p><a href='/'>Bosh sahifa</a>", status_code=403)


# ------------------------------------------------------------------ Voila uslubidagi ilova (SPA)
from .precompressed import PrecompressedFiles  # noqa: E402
from .spa_api import router as _spa_router  # noqa: E402

app.include_router(_spa_router)
from .control import router as _control_router  # noqa: E402

app.include_router(_control_router)
from .virtual import router as _virtual_router  # noqa: E402
app.include_router(_virtual_router)
from .chat import router as _chat_router  # noqa: E402
app.include_router(_chat_router)
from .ludo import router as _ludo_router  # noqa: E402

app.include_router(_ludo_router)
from .assistant import router as _assistant_router  # noqa: E402  «Apex» maskotining aqli

app.include_router(_assistant_router)
from . import voice as _voice  # noqa: E402  ovozli Apex AI (Gemini Live)

app.include_router(_voice.router)
from . import spare as _spare  # noqa: E402  jonli AI limiti tugagandagi oddiy ovozli rejim

app.include_router(_spare.router)
from . import know as _know  # noqa: E402  AI biladigan bozor: narx tarixi, umumiy bozor, yangiliklar

app.include_router(_know.router)
app.include_router(applock.router)
from .coins_market import router as _market_router  # noqa: E402  Market: top 100 kripto

app.include_router(_market_router)
from .coins_market import icon_router as _icon_router  # noqa: E402  asl kripto logotiplari

app.include_router(_icon_router)
if (SPA_DIR / "assets").exists():
    app.mount("/assets", PrecompressedFiles(directory=SPA_DIR / "assets"), name="spa-assets")
if (SPA_DIR / "3d").exists():
    app.mount("/3d", StaticFiles(directory=SPA_DIR / "3d"), name="spa-3d")   # orqa fondagi 3D halqalar (Scene3D.tsx)
if (SPA_DIR / "ui").exists():
    app.mount("/ui", StaticFiles(directory=SPA_DIR / "ui"), name="spa-ui")   # shisha dizayn rasmlari: fon, buyumlar, raqam lentasi (web/src/ui)
if (SPA_DIR / "sfx").exists():
    app.mount("/sfx", StaticFiles(directory=SPA_DIR / "sfx"), name="spa-sfx")   # tugma va natija ovozlari (engine/uisound.ts)


@app.get("/{name}.{ext}", include_in_schema=False)
def spa_file(name: str, ext: str):
    """SPA ildizidagi fayllar: sw.js, manifest, version.json, ikonkalar."""
    from fastapi.responses import FileResponse
    p = (SPA_DIR / f"{name}.{ext}").resolve()
    if p.parent != SPA_DIR.resolve() or not p.is_file() or ext not in ("js", "json", "webmanifest", "svg", "png", "webp", "txt", "html"):
        raise HTTPException(404)
    return FileResponse(p, headers={"Cache-Control": "no-cache" if ext in ("js", "json", "html") else "public, max-age=86400"})


# ------------------------------------------------------------------ Balans (umumiy hisob): admin tasdig'i Telegram'da
from . import wallet as wl  # noqa: E402

wl.install()


def wallet_to_admins(tx_id: int) -> None:
    """To'ldirish (chek rasmi bilan) yoki yechish so'rovini adminlarga Telegram'da yuboradi."""
    if not au.BOT_TOKEN:
        return

    def run():
        import time as _t
        from .db import WalletReceipt, WalletTx
        for _ in range(10):
            with Session() as s0:
                if s0.get(WalletTx, tx_id):
                    break
            _t.sleep(1)
        with Session() as s:
            tx, ids = s.get(WalletTx, tx_id), _admin_tg_ids(s)
            if not tx or not ids:
                return
            who = tx.user.name or tx.user.email
            bal = wl.balance(s, tx.user_id)
            kb = {"inline_keyboard": [[{"text": "✅ Tasdiqlash", "callback_data": f"wal:a:{tx_id}"},
                                       {"text": "❌ Rad etish", "callback_data": f"wal:r:{tx_id}"}]]}
            if tx.kind == "deposit":
                rec = s.get(WalletReceipt, tx_id)
                cap = (f"💰 Balansni to'ldirish #{tx.id}\n${tx.amount:g} · {PROVIDER_LABEL.get(tx.method, tx.method)}\n"
                       f"👤 {who}\nHozirgi balans: ${bal:.2f}")
                head, _, b64 = (rec.data if rec else "").partition(",")
                mime = head[5:].split(";")[0] or "image/jpeg"
                try:
                    blob = _b64.b64decode(b64)
                except ValueError:
                    blob = b""
            else:
                text = (f"🏧 Yechib olish so'rovi #{tx.id}\n${-tx.amount:g} → {tx.note}\n👤 {who}\nBalans: ${bal:.2f}\n\n"
                        "Pulni o'tkazgach «Tasdiqlash» ni bosing.")
        for cid in ids:
            try:
                if tx.kind == "deposit" and blob:
                    if mime.startswith("image/"):
                        au._tg_file("sendPhoto", "photo", "chek." + mime.split("/")[1], blob, mime, chat_id=cid, caption=cap, reply_markup=kb)
                    else:
                        au._tg_file("sendDocument", "document", "chek.pdf", blob, mime, chat_id=cid, caption=cap, reply_markup=kb)
                else:
                    au._tg("sendMessage", chat_id=cid, text=text if tx.kind != "deposit" else cap, reply_markup=kb)
            except Exception as e:  # noqa: BLE001
                logging.getLogger("apex").warning("balans so'rovi adminga yuborilmadi: %s", e)
    import threading
    threading.Thread(target=run, daemon=True, name="wallet-admin").start()


def _wallet_from_tg(tg_id: int, tx_id: int, approve: bool) -> str | None:
    with Session() as s:
        if tg_id not in _admin_tg_ids(s):
            return None
        tx = wl.decide(s, tx_id, approve)
        s.commit()
        if not tx:
            return "ℹ️ Allaqachon ko'rib chiqilgan"
        uid, kind, amt = tx.user.telegram_id, tx.kind, abs(tx.amount)
        bal = wl.balance(s, tx.user_id)
    if uid:
        msg = ((f"✅ Balansingiz ${amt:g} ga to'ldirildi. Balans: ${bal:.2f}. Premium va avto-savdo faol." if kind == "deposit"
                else f"✅ ${amt:g} yechib olindi va o'tkazildi. Balans: ${bal:.2f}.") if approve
               else ("❌ To'ldirish cheki tasdiqlanmadi. Savol bo'lsa — shu botga yozing" if kind == "deposit"
                     else "❌ Yechib olish so'rovi rad etildi. Savol bo'lsa — shu botga yozing"))
        au.send_many([uid], msg)
    return ("✅ Tasdiqlandi" if approve else "❌ Rad etildi")


au.on_wallet = _wallet_from_tg
