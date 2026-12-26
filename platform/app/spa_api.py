"""Voila uslubidagi ilova (React SPA) uchun JSON API: /api/me, /api/auth/*, /api/billing/*, /api/signals, /api/keys.

Voila frontendi kutgan shakllar saqlangan, shuning uchun uning ekranlari (Auth, SocialLogin, Super, PinLock)
deyarli o'zgarishsiz ishlaydi. Mantiq (signal, to'lov, Binance) mavjud serverniki.
"""
from __future__ import annotations

import time

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select

from . import applock
from . import auth as au
from . import billing as bl
from . import compliance, copyset, journal, keycheck, strategies
from . import main as M
from .binance import Binance, ExchangeError
from .db import ApiKey, Bot, Order, PriceAlert, Receipt, Signal, Trade, User
from .security import check_password, hash_password

router = APIRouter(prefix="/api")


def _err(msg: str, code: int = 400):
    return JSONResponse({"message": msg}, status_code=code)


async def _body(request: Request) -> dict:
    try:
        b = await request.json()
        return b if isinstance(b, dict) else {}
    except ValueError:
        return {}


def _ms(dt) -> int | None:
    if dt is None:
        return None
    from datetime import timezone
    return int((dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).timestamp() * 1000)


# ------------------------------------------------------------------ hisob
def _billing() -> dict:
    p = bl.plans_payload()
    plans = [{"id": x["id"], "name": x["name"], "label": x["label"], "uzs": x["uzs"], "usd": x["usd"], "days": x["days"],
              "period": x["period"], "perMonth": x["per_month"], "save": x["save"], "oldUsd": x.get("old_usd")} for x in p["plans"]]
    return {"plans": plans, "providers": p["providers"], "usdRate": p["usd_rate"], "card": p["card"],
            "visa": p["visa"], "visauzs": p["visauzs"], "telegram": False, "hike": p["hike"],
            "usdt": {k: v for k, v in (("trc20", bl.env("PAY_USDT_TRC20")), ("bep20", bl.env("PAY_USDT_BEP20"))) if v}}


@router.post("/ping")
async def ping(request: Request):
    """Ilova ochiq turganda har 2 daqiqada: admin dashboard'idagi onlayn / tashrif hisobi uchun."""
    from . import dashboard as dash
    b = await _body(request)
    ok = dash.record_visit(str(b.get("device") or ""), request.session.get("uid"), str(b.get("src") or "web"))
    return JSONResponse({"ok": ok})


@router.get("/dash-key")
def dash_key():
    """Dashboard imzosining OCHIQ kaliti (Voila / Go Topic tekshirishi uchun). Maxfiy emas."""
    from . import dashboard as dash
    return JSONResponse({"ed25519": dash.public_key_b64()})


@router.get("/admin/dashboard")
def admin_dashboard(request: Request, s=Depends(M.db)):
    from . import dashboard as dash
    u = s.get(User, request.session.get("uid") or 0)
    ok = bool(u and u.is_admin)
    if not ok:  # Telegram bot ichidagi Mini App: initData imzosi + admin Telegram ID
        tg = au.verify_telegram_webapp(request.headers.get("x-tg-init", ""))
        ok = bool(tg and au.is_admin_tg(int(tg["id"])))
        owner = s.scalar(select(User).where(User.telegram_id == int(tg["id"]))) if ok else None
        if owner and applock.status(s, request, owner)["locked"]:   # cookie'siz so'rov PIN'ni chetlab o'tmasin
            return _err("Ilova qulflangan — PIN kiriting", 423)
    if not ok:
        return JSONResponse({"message": "Faqat admin uchun"}, status_code=403)
    if request.query_params.get("only") == "apex":
        return JSONResponse({"at": int(__import__("time").time() * 1000), "apex": dash.collect_own()})
    return JSONResponse(dash.dashboard(force=request.query_params.get("fresh") == "1"))


@router.get("/me")
def me(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    plan = bl.active_plan(s, u)
    out = {"user": None, "plan": "free", "admin": False, "expiresAt": None,
           "googleClientId": au.GOOGLE_CLIENT_ID or None,
           "auth": {"appleClientId": None, "facebookAppId": None, "telegramBot": au.BOT_USERNAME or None, "telegramApp": au.HAS_MAIN_APP},
           "billing": _billing(), "mode": "live" if compliance.live_for(s, u.id if u else None) else "virtual"}
    if u:
        out["user"] = {"id": str(u.id), "email": None if u.email.endswith("@telegram.local") else u.email,
                       "name": u.name or u.email.split("@")[0], "avatar": u.avatar or None,
                       "provider": "google" if u.google_sub else ("telegram" if u.telegram_id else "email")}
        out["plan"] = "free" if not plan["premium"] else ("year" if plan["plan"] == "admin" else plan["plan"])
        if out["plan"] == "free" and bl.is_premium(s, u):
            out["plan"] = "month"      # balansni to'ldirgan foydalanuvchi — Premium (muddatsiz, balans turguncha)
        out["admin"] = bool(u.is_admin)
        out["expiresAt"] = _ms(plan["expires_at"])
        out["pin"] = applock.status(s, request, u)
        out["telegram"] = {"id": u.telegram_id, "linked": bool(u.telegram_id), "notify": bool(u.tg_notify)}
    return out


def _login(request: Request, u: User):
    applock.start_session(request, u.id)
    return {"ok": True}


@router.post("/auth/login")
async def login(request: Request, s=Depends(M.db)):
    b = await _body(request)
    email = str(b.get("email", "")).strip().lower()
    if not applock.login_attempt(request, email):
        return _err("Juda ko'p urinish. 15 daqiqadan keyin qayta urining.", 429)
    u = s.scalar(select(User).where(User.email == email))
    if not u or not u.password_hash or not check_password(str(b.get("password", "")), u.password_hash):
        return _err("Email yoki parol noto'g'ri", 401)
    applock.login_ok(request, email)
    return _login(request, u)


@router.post("/auth/register")
async def register(request: Request, s=Depends(M.db)):
    b = await _body(request)
    email, pw = str(b.get("email", "")).strip().lower(), str(b.get("password", ""))
    if "@" not in email or len(email) > 255:
        return _err("Email noto'g'ri")
    if len(pw) < 8:
        return _err("Parol kamida 8 belgi bo'lsin")
    if s.scalar(select(User).where(User.email == email)):
        return _err("Bu email bilan hisob bor — «Kirish»ni tanlang", 409)
    u = M._new_user(s, email, str(b.get("name", ""))[:80], password_hash=hash_password(pw))
    return _login(request, u)


@router.post("/auth/google")
async def google(request: Request, s=Depends(M.db)):
    info = au.verify_google(str((await _body(request)).get("credential", "")))
    if not info:
        return _err("Google orqali kirib bo'lmadi", 401)
    return _login(request, M._social_user(s, google=info, current=request.session.get("uid") or 0))


@router.post("/auth/telegram")
async def telegram(request: Request, s=Depends(M.db)):
    b = await _body(request)
    tg = None
    if b.get("initData"):
        tg = au.verify_telegram_webapp(str(b["initData"]))
    elif b.get("loginCode"):
        tg = au.take_login(str(b["loginCode"]))
    elif b.get("hash"):
        tg = au.verify_telegram_widget(b)
    if not tg:
        return _err("Telegram ma'lumoti tasdiqlanmadi", 401)
    me_ = s.get(User, request.session.get("uid") or 0)
    if me_ and not me_.telegram_id and not s.scalar(select(User).where(User.telegram_id == tg["id"])):
        me_.telegram_id, me_.tg_notify = tg["id"], True   # kirgan hisobga Telegram ulandi
        s.commit()
        return {"ok": True, "linked": True}
    return _login(request, M._social_user(s, tg=tg))


@router.post("/auth/telegram/start")
def tg_start():
    if not au.BOT_TOKEN or not au.BOT_USERNAME:
        return _err("Telegram bot sozlanmagan", 503)
    return {"code": au.start_login(), "bot": au.BOT_USERNAME}


@router.get("/auth/telegram/check")
def tg_check(code: str = ""):
    return {"status": au.login_status(code)}


@router.post("/auth/logout")
def logout(request: Request):
    applock.end_session(request)
    return {"ok": True}


@router.post("/me/lang")
async def me_lang(request: Request, s=Depends(M.db)):
    """Foydalanuvchi ilovada til tanladi: bot xabarlari ham shu tilda keladi."""
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    lang = str((await _body(request)).get("lang", ""))
    if lang not in ("uz", "ru", "en", "tr", "kk", "ky"):
        return _err("Til noto'g'ri")
    u.lang = au.bl.norm(lang)
    s.commit()
    return {"ok": True}


@router.post("/me/notify")
async def notify(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    u.tg_notify = bool((await _body(request)).get("on", not u.tg_notify))
    s.commit()
    return {"notify": u.tg_notify}


# ------------------------------------------------------------------ signallar
@router.post("/signals/{sid}/close")
def signal_close(sid: int, request: Request, s=Depends(M.db)):
    """Admin signalni qo'lda yopadi: barcha ochiq savdolar bozor narxida yopiladi."""
    u = s.get(User, request.session.get("uid") or 0)
    if not u or not u.is_admin:
        return _err("Faqat admin uchun", 403)
    sig = s.get(Signal, sid)
    if not sig:
        return _err("Signal topilmadi", 404)
    if sig.closed is not None:
        return _err("Signal allaqachon yopilgan", 409)
    errors = M.eng.close_signal(s, sig)
    s.commit()
    return {"ok": True, "id": sid, "result": round(sig.result_pct, 2), "errors": errors[:5]}


def _sig(g: Signal, ref: Trade | None, prices: dict, can_see: bool) -> dict:
    tp = int(g.status[2:]) if g.status.startswith("tp") and g.status[2:].isdigit() else 0
    locked = g.premium and not can_see and g.closed is None
    d = {"id": g.id, "symbol": g.symbol, "base": M.coin_base(g.symbol), "side": g.side, "leverage": g.leverage,
         "premium": g.premium, "locked": locked, "status": g.status, "tp": tp, "result": round(g.result_pct, 2),
         "created": _ms(g.created), "closed": _ms(g.closed), "auto": g.note.startswith("🤖"),
         "icon": f"/static/coins/{M.coin_base(g.symbol).lower()}.svg" if M.coin_base(g.symbol).lower() in M.COINS else None}
    if not locked:
        risk = abs(g.entry - g.stop) / g.entry * 100 if g.entry else 0
        d.update(entry=g.entry, stop=g.stop, targets=list(g.targets), stopPct=round(risk, 2), price=prices.get(g.symbol),
                 pnl=round(ref.pnl_pct, 2) if ref is not None and ref.status == "open" else None)
    return d


@router.get("/signals")
def signals(request: Request, q: str = "", res: str = "", days: int = 0, limit: int = 100, s=Depends(M.db)):
    """Signallar ro'yxati. Qidiruv: q — juftlik (ALGO), res — win|loss|open, days — so'nggi N kun."""
    u = s.get(User, request.session.get("uid") or 0)
    see = bl.is_premium(s, u) if u else False
    st = select(Signal)
    q = "".join(ch for ch in q.upper() if ch.isalnum())[:20]
    if q:
        st = st.where(Signal.symbol.like(f"%{q}%"))
    if res == "win":
        st = st.where(Signal.closed.is_not(None), Signal.result_pct > 0.0001)
    elif res == "loss":
        st = st.where(Signal.closed.is_not(None), Signal.result_pct < -0.0001)
    elif res == "open":
        st = st.where(Signal.closed.is_(None))
    if days > 0:
        from datetime import datetime, timedelta, timezone
        st = st.where(Signal.created >= datetime.now(timezone.utc) - timedelta(days=min(days, 3650)))
    sigs = list(s.scalars(st.order_by(Signal.id.desc()).limit(max(1, min(limit, 300)))))
    refs = {t.signal_id: t for t in s.scalars(select(Trade).where(Trade.mode == "reference",
                                                                  Trade.signal_id.in_([g.id for g in sigs] or [0])))}
    prices = M.all_prices() or {r["symbol"]: r["price"] for r in M.market_rows(200)}
    return {"signals": [_sig(g, refs.get(g.id), prices, see) for g in sigs], "premium": see}


def _ending(t: Trade) -> dict:
    """Signal savdosi qayerda va nima uchun tugagani, har maqsadda qancha qismi yopilgani."""
    note = t.note or ""
    how = ("tp" if t.targets and t.tp_hit >= len(t.targets) else "liq" if "likvid" in note else "be" if "zararsiz" in note
           else "stop" if note.startswith("stop") else "manual")
    end = {"tp": t.targets[-1][0] if t.targets else t.last_price, "be": t.entry_price, "stop": t.stop}.get(how, t.last_price)
    return {"how": how, "exit": end, "split": [round(w) for _, w in t.targets]}


@router.get("/signals/{sid}")
def signal_one(sid: int, request: Request, s=Depends(M.db)):
    """Bitta signal tafsiloti («So'nggi natijalar» qatori bosilganda)."""
    g = s.get(Signal, sid)
    if g is None:
        return _err("Signal topilmadi", 404)
    u = s.get(User, request.session.get("uid") or 0)
    ref = s.scalars(select(Trade).where(Trade.mode == "reference", Trade.signal_id == g.id)).first()
    d = _sig(g, ref, {} if g.closed else M.all_prices(), bl.is_premium(s, u) if u else False)
    if g.closed and ref is not None and ref.status == "closed":
        d.update(_ending(ref))
    return d


@router.get("/stats")
def stats(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    st = M.premium_stats(s, u) if u else M.premium_stats(s, User(id=0))
    rec = [{"id": g.id, "base": M.coin_base(g.symbol), "side": g.side, "leverage": g.leverage, "result": round(g.result_pct, 2),
            "premium": g.premium, "closed": _ms(g.closed),
            "tp": int(g.status[2:]) if g.status.startswith("tp") and g.status[2:].isdigit() else 0} for g in st["recent"]]
    return {"periods": st["periods"], "months": st["months"], "days": st["days"], "dist": st["dist"], "recent": rec, "spark": st["spark"], "sparkUp": st["spark_up"], "open": st["open"], "sim": st["sim"],
            "mine": st["mine"] if u else None}


_STRAT: dict[str, tuple[float, dict]] = {}


@router.get("/strategies")
def strategies_list(s=Depends(M.db)):
    """Ikki haqiqiy signal manbasi va yopilgan signallardan hisoblangan statistikasi (60 s kesh)."""
    hit = _STRAT.get("v")
    if hit and time.time() - hit[0] < 60:
        return hit[1]
    data = _strategies(s)
    _STRAT["v"] = (time.time(), data)
    return data


def _strategies(s) -> dict:
    cfg = M.autosig.config()
    return {"strategies": strategies.build(list(s.scalars(select(Signal).order_by(Signal.id))), M.coin_base),
            "auto": {"enabled": cfg["enabled"], "timeframe": cfg["timeframe"], "dailyMax": cfg["daily_max"],
                     "stopPct": round(cfg["stop_margin"] / max(1, cfg["leverage"]) * 100, 2) if cfg["stop_margin"] else None,
                     "tpR": cfg["tp_r"], "ema": [cfg["ema_fast"], cfg["ema_slow"]]}}


# ------------------------------------------------------------------ signal kartasi uchun mini-grafik
_SPARK: dict[tuple[str, str], tuple[float, dict]] = {}
_SPARK_TF = {"15m": 96, "1h": 72, "4h": 60}


@router.get("/spark/{symbol}")
def spark(symbol: str, tf: str = "15m"):
    """Yopilish narxlari (eskidan yangiga). 60 soniya keshlanadi — har karta Binance'ga alohida so'rov yubormaydi."""
    import time as _t
    base = "".join(ch for ch in symbol.upper() if ch.isalnum())[:20]
    sym = base if base.endswith("USDT") else base + "USDT"
    tf = tf if tf in _SPARK_TF else "15m"
    key = (sym, tf)
    hit = _SPARK.get(key)
    if hit and _t.time() - hit[0] < 60:
        return hit[1]
    try:
        rows = M.eng.public.klines(sym, tf, _SPARK_TF[tf])
    except Exception:
        return _err("Grafik hozir ochilmadi", 503)
    out = {"symbol": sym, "tf": tf, "t0": int(rows[0][0]) if rows else 0, "t1": int(rows[-1][0]) if rows else 0,
           "c": [float(r[4]) for r in rows], "h": max((float(r[2]) for r in rows), default=0), "l": min((float(r[3]) for r in rows), default=0)}
    if len(_SPARK) > 400:
        _SPARK.clear()
    _SPARK[key] = (_t.time(), out)
    return out


_CANDLES: dict[tuple[str, str], tuple[float, dict]] = {}
_CANDLE_TF = {"5m": 288, "15m": 300, "1h": 300, "4h": 300, "1d": 300}


@router.get("/candles/{symbol}")
def candles(symbol: str, tf: str = "15m"):
    """TradingView grafigi uchun shamlar: [vaqt ms, ochilish, yuqori, past, yopilish, hajm]. 30 soniya keshlanadi."""
    import time as _t
    base = "".join(ch for ch in symbol.upper() if ch.isalnum())[:20]
    sym = base if base.endswith("USDT") else base + "USDT"
    tf = tf if tf in _CANDLE_TF else "15m"
    hit = _CANDLES.get((sym, tf))
    if hit and _t.time() - hit[0] < 30:
        return hit[1]
    try:
        rows = M.eng.public.klines(sym, tf, _CANDLE_TF[tf])
        out = {"symbol": sym, "tf": tf, "k": [[int(r[0]), *(float(x) for x in r[1:6])] for r in rows]}
    except Exception:
        return hit[1] if hit else _err("Grafik hozir ochilmadi", 503)      # birja javob bermasa — oxirgi ko'rinish
    if len(_CANDLES) > 300:
        _CANDLES.clear()
    _CANDLES[(sym, tf)] = (_t.time(), out)
    return out


# ------------------------------------------------------------------ narx ogohlantirishlari
def _alert(a: PriceAlert) -> dict:
    return {"id": a.id, "symbol": a.symbol, "base": M.coin_base(a.symbol), "above": a.above, "price": a.price,
            "created": _ms(a.created), "fired": _ms(a.fired), "firedPrice": a.fired_price}


@router.get("/alerts")
def alerts_list(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    rows = list(s.scalars(select(PriceAlert).where(PriceAlert.user_id == u.id).order_by(PriceAlert.id.desc()).limit(50)))
    return {"alerts": [_alert(a) for a in rows], "telegram": bool(u.telegram_id)}


@router.post("/alerts")
async def alerts_add(request: Request, s=Depends(M.db)):
    from .alerts import MAX_ACTIVE
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    b = await _body(request)
    base = "".join(ch for ch in str(b.get("symbol", "")).upper() if ch.isalnum())[:20]
    if not base:
        return _err("Juftlikni kiriting (masalan: BTC)")
    sym = base if base.endswith("USDT") else base + "USDT"
    try:
        price = float(str(b.get("price", "")).replace(",", "."))
    except ValueError:
        return _err("Narxni to'g'ri kiriting")
    if not 0 < price < 1e9:
        return _err("Narxni to'g'ri kiriting")
    try:
        if M.eng.public.rules(sym) is None:
            return _err(f"{sym} Binance Futures'da topilmadi", 404)
        cur = float(M.eng.public.mark_price(sym))
    except Exception:
        return _err("Narxni olib bo'lmadi, birozdan keyin qayta urining", 503)
    if abs(price - cur) / cur < 0.0005:
        return _err("Narx hozirgi narxga juda yaqin")
    active = s.scalar(select(func.count()).select_from(PriceAlert).where(PriceAlert.user_id == u.id, PriceAlert.fired.is_(None))) or 0
    if active >= MAX_ACTIVE:
        return _err(f"Ko'pi bilan {MAX_ACTIVE} ta faol ogohlantirish")
    a = PriceAlert(user_id=u.id, symbol=sym, above=price > cur, price=price)
    s.add(a)
    s.commit()
    return {"alert": _alert(a), "current": cur, "telegram": bool(u.telegram_id)}


@router.delete("/alerts/{aid}")
def alerts_del(aid: int, request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    a = s.get(PriceAlert, aid)
    if not u or not a or a.user_id != u.id:
        return _err("Topilmadi", 404)
    s.delete(a)
    s.commit()
    return {"ok": True}


# ------------------------------------------------------------------ Binance kalitlari
@router.get("/keys")
def keys(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    return {"keys": [{"id": k.id, "label": k.label, "hint": k.key_hint, "testnet": k.testnet}
                     for k in s.scalars(select(ApiKey).where(ApiKey.user_id == u.id))]}


@router.post("/keys")
def key_add(request: Request, b: dict = Depends(_body), s=Depends(M.db)):      # def: Binance javobini kutish butun serverni to'xtatmaydi
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    uid, k, sec, test = u.id, keycheck.clean(b.get("apiKey")), keycheck.clean(b.get("apiSecret")), bool(b.get("testnet"))
    s.rollback()                  # Binance javobini kutganda baza ulanishi band turmasin
    try:
        seen = keycheck.verify(M.Binance, uid, k, sec, test)
    except keycheck.Refused as e:
        return _err(str(e))
    u = s.get(User, uid)
    key = keycheck.store(s, uid, k, sec, str(b.get("label") or ""), test)
    s.flush()
    _auto_bot(s, u, key)          # kalit ulanishi bilan avto-savdo boti yoqiladi
    s.commit()
    M._bal_cache.pop(uid, None)
    return {"ok": True, **seen}


@router.delete("/keys/{kid}")
def key_del(kid: int, request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    k = s.get(ApiKey, kid)
    if not u or not k or k.user_id != u.id:
        return _err("Topilmadi", 404)
    for bot in s.scalars(select(Bot).where(Bot.api_key_id == k.id)):
        bot.api_key_id, bot.active = None, False
    M.forget_key(s, u.id, k.id)
    s.delete(k)
    s.commit()
    return {"ok": True}


# ------------------------------------------------------------------ avto-savdo (signal → Binance'da pozitsiya)
AUTO_NAME = "Avto-savdo"


def _auto_bot(s, u: User, key: ApiKey | None = None) -> Bot | None:
    bot = s.scalar(select(Bot).where(Bot.user_id == u.id, Bot.name == AUTO_NAME))
    key = key or s.scalar(select(ApiKey).where(ApiKey.user_id == u.id).order_by(ApiKey.id.desc()))
    if not key:
        return bot
    if bot is None:
        bot = Bot(user_id=u.id, name=AUTO_NAME, mode="live", active=bl.is_premium(s, u), size_pct=5.0,
                  leverage=min(20, M.eng.MAX_LEVERAGE), max_positions=3, max_daily_loss_pct=20.0, breakeven_after_tp1=True)
        s.add(bot)
    bot.api_key_id, bot.mode = key.id, "live"
    return bot


def _bot_json(s, bot: Bot | None, uid: int | None = None) -> dict:
    live = compliance.live_for(s, bot.user_id if bot else uid)   # o'chiq bo'lsa bot Binance'ga real buyurtma yubormaydi — ilova buni aytadi
    if not bot:
        return {"bot": None, "live": live}
    opened = s.scalar(select(M.func.count()).select_from(Trade).where(Trade.bot_id == bot.id, Trade.status == "open")) or 0
    return {"live": live, "bot": {"active": bot.active and bot.api_key_id is not None and bl.is_premium(s, bot.user),
                    "sizePct": bot.size_pct, "leverage": bot.leverage,
                    "maxPositions": bot.max_positions, "open": opened,
                    "configured": bot.copy_set is not None, "maxLeverage": M.eng.MAX_LEVERAGE, "copy": copyset.current(bot)}}


@router.get("/autotrade")
def autotrade(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    return _bot_json(s, s.scalar(select(Bot).where(Bot.user_id == u.id, Bot.name == AUTO_NAME)), u.id)


@router.post("/autotrade")
async def autotrade_set(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    b = await _body(request)
    bot = _auto_bot(s, u)
    if not bot or not bot.api_key_id:
        return _err("Avval Binance kalitini ulang")
    if b.get("active") and not bl.is_premium(s, u):
        return _err("Avto-savdo faqat Premium obunada ishlaydi", 402)
    if "copy" in b:                           # usta: to'liq to'plam, server tekshiradi
        sent = b["copy"]
        if isinstance(sent, dict) and bot.copy_set and "maxExposure" not in sent:      # eski ilova limitni jim o'chirmasin
            sent = {**sent, "maxExposure": bot.copy_set.get("maxExposure", 0)}
        try:
            copyset.apply(bot, copyset.clean(sent, M.eng.MAX_LEVERAGE))
        except copyset.CopyError as e:
            return _err(str(e))
    if "active" in b:
        if bot.active != bool(b["active"]):
            journal.add(s, u.id, "resume" if b["active"] else "pause", "Avto-savdo yoqildi" if b["active"] else "Avto-savdo pauza qilindi")
        bot.active = bool(b["active"])
    if "sizePct" in b:
        bot.size_pct = max(1.0, min(25.0, float(b["sizePct"])))
    if "maxPositions" in b:
        bot.max_positions = max(1, min(10, int(b["maxPositions"])))
    if bot.copy_set and "copy" not in b:      # eski ekran tugmalari ham sozlangan to'plam bilan mos qolsin
        bot.copy_set = {**bot.copy_set, "sizePct": bot.size_pct, "maxPositions": bot.max_positions}
    s.commit()
    return _bot_json(s, bot)


# ------------------------------------------------------------------ to'lov
@router.post("/billing/order")
async def order(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    b = await _body(request)
    try:
        o, url = bl.create_order(s, u, str(b.get("plan")), str(b.get("provider")), str(request.base_url).rstrip("/"))
    except bl.BillingError as e:
        return _err(str(e))
    s.commit()
    return {"id": o.id, "payUrl": url}


@router.get("/billing/order")
def order_status(id: int, request: Request, s=Depends(M.db)):
    o = s.get(Order, id)
    if not o or o.user_id != request.session.get("uid"):
        return _err("Topilmadi", 404)
    return {"status": o.status}


@router.post("/billing/card")
async def card(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    b = await _body(request)
    try:
        o = bl.create_card_order(s, u, str(b.get("plan")), str(b.get("receipt", "")), str(b.get("kind", "card")))
    except bl.BillingError as e:
        return _err(str(e))
    s.commit()
    return {"id": o.id}


_ = (Receipt, Binance)  # eksport uchun


# ------------------------------------------------------------------ Balans (umumiy hisob)
@router.get("/wallet")
def wallet_get(request: Request, s=Depends(M.db)):
    from . import wallet as wl
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    pend = s.scalars(select(wl.WalletTx).where(wl.WalletTx.user_id == u.id, wl.WalletTx.status == "review"))
    pdep = sum(x.amount for x in pend if x.kind == "deposit")
    return {"live": M.eng.live_enabled() and not compliance.owner_only(), "deposits": compliance.deposits_open(), "terms": u.wallet_terms_at is not None, "balance": round(wl.balance(s, u.id), 2),
            "pendingDeposit": round(pdep, 2), "pendingWithdraw": round(wl.pending_withdraw(s, u.id), 2),
            "premiumMin": wl.PREMIUM_MIN(), "minDeposit": wl.MIN_DEPOSIT(), "premium": bl.is_premium(s, u),
            "history": wl.history(s, u.id)}


@router.post("/wallet/terms")
def wallet_terms(request: Request, s=Depends(M.db)):
    from datetime import datetime, timezone
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    u.wallet_terms_at = datetime.now(timezone.utc)
    s.commit()
    return {"ok": True}


@router.post("/wallet/deposit")
async def wallet_deposit(request: Request, s=Depends(M.db)):
    from . import wallet as wl
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    if not compliance.deposits_open():
        return _err("To'ldirish vaqtincha to'xtatilgan. Yechib olish ishlaydi.", 403)
    if not u.wallet_terms_at:
        return _err("Avval foydalanish shartlariga rozilik bering")
    b = await _body(request)
    try:
        tx = wl.create_deposit(s, u, float(b.get("amount") or 0), str(b.get("method", "")), str(b.get("receipt", "")))
    except (wl.WalletError, ValueError) as e:
        return _err(str(e))
    s.commit()
    M.wallet_to_admins(tx.id)
    return {"id": tx.id}


@router.post("/wallet/withdraw")
async def wallet_withdraw(request: Request, s=Depends(M.db)):
    from . import wallet as wl
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return _err("Avval kiring", 401)
    b = await _body(request)
    try:
        tx = wl.create_withdraw(s, u, float(b.get("amount") or 0), str(b.get("dest", "")))
    except (wl.WalletError, ValueError) as e:
        return _err(str(e))
    s.commit()
    M.wallet_to_admins(tx.id)
    return {"id": tx.id}


# ---------- Fikrlar («Fikringiz» formasi) ----------
from .db import Review  # noqa: E402


@router.get("/reviews/mine")
def review_mine(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return JSONResponse({"message": "Kirilmagan"}, status_code=401)
    r = s.get(Review, u.id)
    return {"review": {"rating": r.rating, "text": r.text, "status": r.status} if r else None}


@router.post("/reviews")
async def review_post(request: Request, s=Depends(M.db)):
    u = s.get(User, request.session.get("uid") or 0)
    if not u:
        return JSONResponse({"message": "Fikr qoldirish uchun hisobga kiring"}, status_code=401)
    try:
        body = await request.json()
    except Exception:
        body = {}
    rating = int(body.get("rating") or 0) if str(body.get("rating") or "").isdigit() else 0
    text = str(body.get("text") or "").strip()[:400]
    if not 1 <= rating <= 5:
        return JSONResponse({"message": "Bahoni tanlang (1–5)"}, status_code=400)
    if len(text) < 10:
        return JSONResponse({"message": "Kamida 10 ta harf yozing"}, status_code=400)
    r = s.get(Review, u.id) or Review(user_id=u.id)
    r.rating, r.text, r.status = rating, text, "pending"
    s.add(r)
    s.commit()
    if au.BOT_TOKEN:
        import threading
        who = u.name or u.email.split("@")[0]
        msg = f"💬 Yangi fikr (Apexory)\n{'★' * rating}{'☆' * (5 - rating)} — {who}\n\n{text}"
        ids = M._admin_tg_ids(s)

        def run():
            for cid in ids:
                try:
                    au._tg("sendMessage", chat_id=cid, text=msg)
                except Exception:
                    pass
        threading.Thread(target=run, daemon=True).start()
    return {"ok": True}
