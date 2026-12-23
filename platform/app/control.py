"""Nazorat markazi: pozitsiyalar (likvidatsiya, TP/SL), xavf holati, nusxa jurnali, kalit ruxsatlari, xabarlar, CSV
va foydalanuvchining o'zi tasdiqlaydigan amallar (yopish, TP/SL, favqulodda to'xtatish).

O'qish hamma ulangan hisobda ishlaydi. Buyurtma yuboradigan amallar SERVERDA alohida kalit bilan yopilgan
(MANUAL_ORDERS_ENABLED, standart — o'chiq) va har safar 4 raqamli PIN so'raydi. LIVE_TRADING_ENABLED bilan bog'liq emas.
"""
from __future__ import annotations

import csv
import io
import json
import logging
import math
import os
import threading
import time
from datetime import datetime

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse, Response
from sqlalchemy import func, select

from . import applock, compliance, copyset, guard, journal
from . import auth as au
from . import main as M
from . import portfolio as pf
from .billing import is_premium
from .binance import WEIGHT_CAP, ExchangeError, used_weight
from .db import ApiKey, Bot, Session, Signal, Trade, User
from .sizing import d, floor_step, round_tick
from .spa_api import AUTO_NAME, _auto_bot, _err

log = logging.getLogger("apex.control")
router = APIRouter(prefix="/api")

LIVE_TTL, DAY_TTL, PERM_TTL, INFO_TTL = 12, 90, 600, 60
MAX_SYMBOL_ORDERS = 12            # shuncha pozitsiyagacha TP/SL alohida o'qiladi
_cache: dict[tuple, tuple[float, object]] = {}
_busy: set = set()
_reading: set = set()             # shu hisob uchun o'qish ketmoqda (parallel so'rovlar birjaga ko'paymaydi)
_info_limit = pf.Limiter()        # ochiq bozor ma'lumoti portfel limitini yemaydi
_lock = threading.Lock()


def manual_enabled() -> bool:
    return os.environ.get("MANUAL_ORDERS_ENABLED", "0") == "1"


def manual_for(s, uid: int) -> bool:
    """Shu foydalanuvchi ilovadan buyurtma yubora oladimi («faqat egasi» rejimida — faqat egasi)."""
    return manual_enabled() and (not compliance.owner_only() or not compliance.refusal(s, uid))


def _get(key: tuple, ttl: float):
    hit = _cache.get(key)
    return hit[1] if hit and time.time() - hit[0] < ttl else None


def _put(key: tuple, value):
    if len(_cache) > 2000:
        old = time.time() - PERM_TTL
        for k in [k for k, (at, _) in list(_cache.items()) if at < old] or list(_cache)[:500]:
            _cache.pop(k, None)
    _cache[key] = (time.time(), value)
    return value


_fresh: list[float] = []
FRESH_TTL, FRESH_PER_MIN = 30, 10


def _fresh_ok() -> bool:
    """Majburiy yangilash hamma uchun umumiy chegarada: Binance limiti savdo bilan bitta."""
    t = time.time()
    _fresh[:] = [x for x in _fresh if t - x < 60]
    if len(_fresh) >= FRESH_PER_MIN:
        return False
    _fresh.append(t)
    return True


def _user(request: Request, s) -> User | None:
    return s.get(User, request.session.get("uid") or 0)


def _bot(s, uid: int) -> Bot | None:
    return s.scalar(select(Bot).where(Bot.user_id == uid, Bot.name == AUTO_NAME))


def _key(s, u: User) -> ApiKey | None:
    """Bot savdo qiladigan kalit: nazorat va amallar aynan o'sha hisobga tegishli bo'ladi."""
    bot = _bot(s, u.id)
    k = s.get(ApiKey, bot.api_key_id) if bot and bot.api_key_id else None
    return k if k and k.user_id == u.id else M._own_key(s, u)


def _once(key: tuple, fn, ttl_fail: float = 20):
    """Bitta kalit uchun bir vaqtda bitta birja o'qishi; xato ham qisqa vaqt eslab qolinadi."""
    bad = _get(("err", *key), ttl_fail)
    if bad:
        raise ExchangeError(*bad)
    with _lock:
        if key in _reading:
            raise ExchangeError("BUSY", "")
        _reading.add(key)
    try:
        if pf.limiter.paused() or used_weight() > WEIGHT_CAP * 0.6:
            raise ExchangeError("BUSY", "")
        return _put(key, fn())
    except ExchangeError as e:
        pf.limiter.seen(e)
        _put(("err", *key), (e.code, str(e).split(": ", 1)[-1]))
        raise
    finally:
        with _lock:
            _reading.discard(key)


# ------------------------------------------------------------------ holat
def _account(x, slot: tuple) -> dict:
    """Bitta o'qishda: balans, pozitsiyalar (TP/SL bilan) va bugungi natija."""
    sm, raw = x.summary(), x.positions()
    sm["upnl"] = sum(float(p.get("unRealizedProfit") or 0) for p in raw)       # isolated pozitsiyalar ham kiradi
    ps = [guard.position(p) for p in raw]
    for p in ps[:MAX_SYMBOL_ORDERS]:
        try:
            p["stop"], p["takes"] = guard.levels(x.open_orders(p["symbol"]), p["side"])
            p["known"] = True
        except ExchangeError as e:             # o'qilmadi — «stop yo'q» deyilmaydi
            pf.limiter.seen(e)
            p["stop"], p["takes"], p["known"] = None, [], False
    for p in ps[MAX_SYMBOL_ORDERS:]:
        p["stop"], p["takes"], p["known"] = None, [], False
    rates = _get(("funding",), INFO_TTL)
    if ps and rates is None:
        try:
            rates = _put(("funding",), {r["symbol"]: (float(r.get("lastFundingRate") or 0) * 100, int(r.get("nextFundingTime") or 0))
                                        for r in x.premium_index()})
        except ExchangeError:
            rates = {}
    for p in ps:
        f = (rates or {}).get(p["symbol"])
        p["funding"], p["nextFunding"] = f if f else (None, None)
    net = _get(("day", *slot), DAY_TTL)
    if net is None:
        try:
            pf.limiter.take()
            net = _put(("day", *slot), guard.day_net(x))
        except ExchangeError as e:
            pf.limiter.seen(e)
    return {**sm, "equity": sm["wallet"] + sm["upnl"], "positions": sorted(ps, key=lambda p: -p["size"]), "dayNet": net}


@router.get("/control")
def control(request: Request, s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    uid, k = u.id, _key(s, u)
    bot = _bot(s, uid)
    cs = copyset.current(bot) if bot else None
    live, manual = compliance.live_for(s, u.id), manual_for(s, u.id)
    base = {"ok": True, "connected": bool(k), "live": live, "manual": manual, "feePct": M.eng.FEE * 100, "maxLeverage": M.eng.MAX_LEVERAGE, "notify": journal.prefs(u), "telegram": bool(u.telegram_id),
            "journal": journal.rows(s, uid, 40), "bot": None if not bot else {
                "active": bool(bot.active and bot.api_key_id), "configured": bot.copy_set is not None,
                "open": s.scalar(select(func.count()).select_from(Trade).where(Trade.bot_id == bot.id, Trade.status == "open")) or 0,
                "maxPositions": bot.max_positions, "dailyLossPct": cs["dailyLossPct"], "maxExposure": cs["maxExposure"]}}
    if not k:
        return base
    slot = (uid, k.id)
    acct = _get(("acct", *slot), LIVE_TTL)
    if acct is None:
        testnet = k.testnet
        s.expunge(k)
        s.rollback()                           # Binance javobini kutayotganda DB ulanishi band turmaydi
        try:
            acct = _once(("acct", *slot), lambda: {**_account(M._key_client(k), slot), "testnet": testnet})
        except (ExchangeError, ValueError) as e:
            return {**base, "ok": False, "error": journal.explain(e)}
    ps, eq = acct["positions"], acct["equity"]
    limit = base["bot"]["dailyLossPct"] if base["bot"] else None
    lost = None if acct["dayNet"] is None else guard.day_loss_pct(acct["dayNet"], acct["wallet"], acct["upnl"])
    return {**base, "account": {**acct, "risk": {
        "lossPct": None if lost is None else round(lost, 2), "limitPct": limit,
        "lev": round(sum(p["size"] for p in ps) / eq, 2) if eq > 0 else 0.0,
        "marginPct": round(sum(p["margin"] for p in ps) / eq * 100, 1) if eq > 0 else 0.0,
        "near": [p["symbol"] for p in ps if p["near"]], "noStop": [p["symbol"] for p in ps if p["known"] and p["stop"] is None]}}}


@router.get("/control/journal")
def journal_more(request: Request, before: int = 0, s=Depends(M.db)):
    u = _user(request, s)
    return {"rows": journal.rows(s, u.id, 40, before or None)} if u else _err("Avval kiring", 401)


@router.post("/control/notify")
def notify(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    patch = {k: v for k, v in b.items() if k in journal.PREFS and isinstance(v, bool)}
    if any(patch.values()) and not u.telegram_id:
        return _err("Avval Telegram'ni ulang: xabarlar bot orqali keladi")
    u.notify_set = {**journal.prefs(u), **patch}
    s.commit()
    return {"notify": journal.prefs(u)}


@router.get("/keys/check")
def key_check(request: Request, s=Depends(M.db)):
    """Kalit holati: ruxsatlar, IP cheklovi, muddat va pozitsiya rejimi. Kalitning o'zi qaytarilmaydi."""
    u = _user(request, s)
    k = _key(s, u) if u else None
    if not k:
        return _err("Binance kaliti ulanmagan", 404) if u else _err("Avval kiring", 401)
    key = ("perm", u.id, k.id)
    hit = _get(key, FRESH_TTL if request.query_params.get("fresh") and _fresh_ok() else PERM_TTL)     # «Qayta tekshirish»: Binance'da hozirgina o'zgargan bo'lishi mumkin
    if hit:
        return hit
    out = {"hint": k.key_hint, "testnet": k.testnet, "added": int(k.created.timestamp() * 1000) if k.created else None}
    s.expunge(k)
    s.rollback()

    def read() -> dict:
        x = M._key_client(k)
        out["hedge"] = x.hedge_mode()
        if not k.testnet:
            r = x.restrictions()
            out.update({"futures": bool(r.get("enableFutures")), "withdraw": bool(r.get("enableWithdrawals")),
                    "transfer": bool(r.get("enableInternalTransfer") or r.get("permitsUniversalTransfer")),
                    "ip": bool(r.get("ipRestrict")), "expires": r.get("tradingAuthorityExpirationTime") or None})
        return {**out, "ok": True}

    try:
        return _once(key, read)
    except (ExchangeError, ValueError) as e:
        return {**out, "ok": False, "error": journal.explain(e)}


# ------------------------------------------------------------------ bozor: ochiq futures ma'lumoti
@router.get("/futures-info/{sym}")
def futures_info(sym: str):
    base = "".join(ch for ch in sym.upper() if ch.isascii() and ch.isalnum())[:20]
    prices = M.all_prices()
    symbol = next((x for x in (f"{base}USDT", f"1000{base}USDT") if x in prices), None)
    if not symbol:
        return _err("Bu tanga Binance Futures'da yo'q", 404)
    hit = _get(("info", symbol), INFO_TTL)
    if hit:
        return hit
    try:
        _info_limit.take()
        return _put(("info", symbol), {"ok": True, "symbol": symbol, **M.Binance(timeout=6).futures_info(symbol)})
    except (ExchangeError, ValueError, KeyError, IndexError) as e:
        if isinstance(e, ExchangeError):
            _info_limit.seen(e)
        return _err(journal.explain(e) if isinstance(e, ExchangeError) else "Ma'lumot o'qilmadi", 502)


# ------------------------------------------------------------------ CSV
def _csv(rows: list[dict]) -> bytes:
    names = {"REALIZED_PNL": "Yopilgan PnL", "COMMISSION": "Komissiya", "FUNDING_FEE": "Funding", "TRANSFER": "O'tkazma"}
    f = io.StringIO()
    w = csv.writer(f)
    w.writerow(["Vaqt (Toshkent)", "Tur", "Juftlik", "Summa", "Aktiv", "ID"])
    for r in rows:
        w.writerow([datetime.fromtimestamp(int(r["time"]) / 1000, pf.TZ).strftime("%Y-%m-%d %H:%M:%S"),
                    names.get(r.get("incomeType"), r.get("incomeType")), r.get("symbol", ""), r.get("income"), r.get("asset", ""), r.get("tranId", "")])
    return b"\xef\xbb\xbf" + f.getvalue().encode()


@router.post("/portfolio/export")
def export(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    """90 kunlik daromad tarixi CSV'da. to=telegram — fayl foydalanuvchining o'z chatiga boradi (Telegram ichida yuklab olish ishlamaydi)."""
    u = _user(request, s)
    k = M._own_key(s, u) if u else None
    if not k:
        return _err("Binance kaliti ulanmagan", 404) if u else _err("Avval kiring", 401)
    chat, to_tg = u.telegram_id, b.get("to") == "telegram"
    if to_tg and not chat:
        return _err("Avval Telegram'ni ulang")
    slot = ("csv", u.id)
    if _get(slot, 30):
        return _err("Fayl hozirgina tayyorlandi. Yarim daqiqadan keyin qayta urining.", 429)
    _put(slot, True)
    s.expunge(k)
    s.rollback()
    try:
        rows, complete = pf.fetch_income(M._key_client(k), int(time.time() * 1000))
    except (ExchangeError, ValueError) as e:
        return _err(journal.explain(e), 502)
    name = f"apextrader-{datetime.now(pf.TZ):%Y-%m-%d}.csv"
    if to_tg:
        try:
            au._tg_file("sendDocument", "document", name, _csv(rows), "text/csv", chat_id=chat,
                        caption="Binance Futures: 90 kunlik tarix" + ("" if complete else " (yozuvlar ko'p, bir qismi)"))
        except Exception as e:  # noqa: BLE001 — bot bloklangan yoki Telegram javob bermadi
            log.info("csv yuborilmadi: %s", type(e).__name__)
            return _err("Bot sizga yoza olmadi. Telegram'da botni ochib /start bosing.", 502)
        return {"ok": True}
    return Response(_csv(rows), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})


# ------------------------------------------------------------------ foydalanuvchi tasdiqlaydigan amallar
OFF = "Ilovadan buyurtma yuborish serverda o'chirilgan. Pozitsiyani Binance ilovasida boshqaring."


class Refuse(Exception):
    def __init__(self, res):
        self.res = res


def _ready(request: Request, s, b: dict) -> tuple[User, object]:
    """Umumiy eshik: kirgan, amallar yoqilgan, PIN to'g'ri, kalit bor, One-way rejim. Aks holda Refuse."""
    u = _user(request, s)
    if not u:
        raise Refuse(_err("Avval kiring", 401))
    if not manual_for(s, u.id):
        raise Refuse(_err(OFF, 403))
    k = _key(s, u)
    if not k:
        raise Refuse(_err("Binance kaliti ulanmagan", 404))
    bad = applock._try_pin(request, s, u, str(b.get("pin", "")))
    if bad is not None:
        raise Refuse(bad)
    x = M._key_client(k)
    if x.hedge_mode():
        raise Refuse(_err("Binance'da Hedge Mode yoqilgan — One-way Mode'ga o'tkazing", 409))
    return u, x


def _one(x, symbol: str) -> dict:
    raw = next((p for p in x.positions() if p["symbol"] == symbol), None)
    if not raw:
        raise Refuse(_err("Bu pozitsiya allaqachon yopilgan", 409))
    return {**guard.position(raw), "qty": abs(d(raw["positionAmt"]))}


def _close(x, p: dict, pct: float) -> str:
    """Reduce-only bozor buyrug'i. To'liq yopilsa qolgan TP/SL ham olinadi. Qaytadi: jurnal matni."""
    rules = x.rules(p["symbol"])
    qty = p["qty"] if pct >= 100 else floor_step(p["qty"] * d(pct) / 100, rules.step if rules else d("0.001"))
    if qty <= 0 or (rules and pct < 100 and qty < rules.min_qty):
        raise Refuse(_err("Bu ulush juda kichik. Kattaroq foiz tanlang."))
    try:
        x.market(p["symbol"], guard.close_side(p["side"]), qty, reduce_only=True)
    except ExchangeError as e:
        if e.code != "NET":
            raise
        log.warning("yopish javobi kelmadi: %s", p["symbol"])          # bajarilgan bo'lishi mumkin — holat birjadan o'qiladi
    try:
        now = next((abs(d(q["positionAmt"])) for q in x.positions() if q["symbol"] == p["symbol"]), d(0))
    except ExchangeError:
        raise Refuse(_err("Buyruq yuborildi, lekin natija noma'lum. Qayta bosishdan oldin pozitsiyani Binance'da tekshiring.", 502)) from None
    if now >= p["qty"]:
        raise Refuse(_err("Pozitsiya yopilmadi. Qayta urining yoki Binance ilovasida yoping.", 502))
    if now > p["qty"] - qty:
        return f"qisman yopildi, {now.normalize():f} qoldi. Stop joyida"
    if now == 0:
        try:
            x.cancel_all(p["symbol"])
        except ExchangeError as e:
            log.warning("TP/SL olinmadi %s: %s", p["symbol"], e.code)
            return "to'liq yopildi, qolgan TP/SL buyurtmalarni Binance'da tekshiring"
        return "to'liq yopildi"
    return f"{pct:g}% yopildi"


def _act(request: Request, s, b: dict, fn):
    """Bitta foydalanuvchining amallari navbatma-navbat: ikki marta bosish ikkita buyurtma bo'lmaydi."""
    uid = request.session.get("uid") or 0
    with _lock:
        if uid in _busy:
            return _err("Oldingi amal hali tugamadi", 409)
        _busy.add(uid)
    try:
        u, x = _ready(request, s, b)
        rid = str(b.get("rid", ""))[:40]
        if not rid or _get(("rid", uid, rid), 300):
            return _err("Bu buyruq allaqachon yuborilgan", 409)
        _put(("rid", uid, rid), True)
        return fn(u, x)
    except Refuse as e:
        return e.res
    except ExchangeError as e:
        if uid:
            journal.add(s, uid, "error", journal.explain(e), str(b.get("symbol", ""))[:30])
            s.commit()
        return _err(journal.explain(e), 502)
    finally:
        with _lock:
            _busy.discard(uid)
            for key in [k for k in list(_cache) if k[0] in ("acct", "day") and k[1] == uid]:
                _cache.pop(key, None)
        M._bal_cache.pop(uid, None)


MIN_OPEN = 1.0                    # USDT; tanga bo'yicha eng kichik hajmni birja qoidasi (engine) tekshiradi


@router.post("/control/open")
def open_position(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    """Signal bo'yicha foydalanuvchining Binance Futures balansidan real pozitsiya: summa va yelka uning tanlovi, stop va TP signaldan."""
    def run(u, x):
        try:
            amount, lev, sid = float(b.get("amount")), int(b.get("leverage")), int(b.get("signal"))
        except (TypeError, ValueError, OverflowError):
            return _err("Summa noto'g'ri")
        if not math.isfinite(amount) or amount < MIN_OPEN:
            return _err(f"Kamida ${MIN_OPEN:g}")
        sig = s.get(Signal, sid)
        if not sig:
            return _err("Signal topilmadi", 404)
        if sig.premium and not is_premium(s, u):
            return _err("Bu Premium signal", 403)
        if sig.closed is not None:
            return _err("Signal allaqachon yopilgan", 409)
        if sig.status != "open":
            return _err("Signal birinchi targetga yetgan, endi kirish kech", 409)
        if not 1 <= lev <= min(sig.leverage, M.eng.MAX_LEVERAGE):
            return _err(f"Yelka 1 dan {min(sig.leverage, M.eng.MAX_LEVERAGE)} gacha")
        fresh = _bot(s, u.id) is None
        bot = _auto_bot(s, u)
        if fresh:                               # qo'lda ochish avto-savdoni o'zi yoqib qo'ymaydi
            bot.active = False
        s.flush()
        try:
            t = M.eng.open_trade(s, user=u, bot=bot, signal=sig, symbol=sig.symbol, side=sig.side, leverage=lev, stop=sig.stop,
                                 targets=list(sig.targets), mode="live", margin=math.floor(amount * 100 + 1e-6) / 100, manual=True)
        except M.eng.TradeError as e:
            return _err(journal.explain(e), 409)
        s.flush()
        naked = t.note.startswith(M.eng.NO_STOP)
        if t.status != "open" or naked:
            why = journal.explain(t.note)
            journal.add(s, u.id, "error", why, t.symbol)
            s.commit()
            return _err(why, 502 if naked else 409)
        msg = f"{t.side} {t.leverage}x ochildi, kirish {t.entry_price:.8g}, marja {t.margin:.2f} USDT, stop {t.stop:.8g}"
        journal.add(s, u.id, "open", f"Siz ochdingiz: {msg}" + (f". {t.note}" if t.note else ""), t.symbol)
        s.commit()
        return {"ok": True, "message": msg + (f". {t.note}" if t.note else "")}
    return _act(request, s, b, run)


@router.post("/control/close")
def close(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    def run(u, x):
        try:
            pct = float(b.get("pct", 100))
        except (TypeError, ValueError):
            pct = math.nan
        if not 1 <= pct <= 100:
            return _err("Ulush 1% dan 100% gacha")
        p = _one(x, str(b.get("symbol", "")))
        msg = _close(x, p, pct)
        journal.add(s, u.id, "order", f"Siz yopdingiz: {msg}", p["symbol"])
        s.commit()
        return {"ok": True, "message": msg}
    return _act(request, s, b, run)


@router.post("/control/tpsl")
def tpsl(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    """Stop va/yoki to'liq Take Profit narxini o'zgartirish. Stopni olib tashlash yo'q — faqat ko'chirish."""
    def num(key: str) -> float | None:
        if b.get(key) in (None, ""):
            return None
        try:
            v = float(b[key])
        except (TypeError, ValueError):
            v = math.nan
        if not (math.isfinite(v) and v > 0):
            raise Refuse(_err("Narx noto'g'ri"))
        return v

    def run(u, x):
        stop, take = num("stop"), num("take")
        if stop is None and take is None:
            return _err("Stop yoki Take Profit narxini kiriting")
        p = _one(x, str(b.get("symbol", "")))
        long, mark, sym = p["side"] == "LONG", p["mark"], p["symbol"]
        if stop is not None and (stop >= mark if long else stop <= mark):
            return _err("Stop hozirgi narxdan " + ("past" if long else "yuqori") + " bo'lishi kerak")
        if stop is not None and p["liq"] and (stop <= p["liq"] if long else stop >= p["liq"]):
            return _err("Stop likvidatsiya narxidan keyin turibdi, u ishlamaydi")
        if take is not None and (take <= mark if long else take >= mark):
            return _err("Take Profit hozirgi narxdan " + ("yuqori" if long else "past") + " bo'lishi kerak")
        done = []
        orders = x.open_orders(sym)
        if stop is not None:
            guard.replace_stop(x, sym, p["side"], p["qty"], stop, orders)
            done.append(f"stop {stop:.8g}")
            bot = _bot(s, u.id)
            t = s.scalar(select(Trade).where(Trade.user_id == u.id, Trade.symbol == sym, Trade.mode == "live", Trade.status == "open",
                                             Trade.bot_id == bot.id)) if bot else None
            if t:                               # endi stopni foydalanuvchi boshqaradi: TP1'dan keyin avtomatik ko'chirilmaydi
                t.stop, t.breakeven_after_tp1 = stop, False
            journal.add(s, u.id, "order", f"Siz stopni ko'chirdingiz: {stop:.8g}", sym)
            s.commit()                          # TP qadami o'tmasa ham bajarilgan ish yozilib qoladi
        if take is not None:
            cs, rules = guard.close_side(p["side"]), x.rules(sym)
            if rules is None:
                return _err(f"{sym} Binance Futures'da yo'q")
            for o in [o for o in orders if o["side"] == cs and o["type"] in guard.TAKES]:
                x.cancel_order(sym, o["id"], o["algo"])
            try:
                x.conditional(sym, cs, "TAKE_PROFIT_MARKET", round_tick(d(take), rules.tick), close_position=True)
            except ExchangeError as e:
                journal.add(s, u.id, "error", "eski Take Profit olindi, yangisi qo'yilmadi", sym)
                s.commit()
                return _err(f"Eski Take Profit olindi, yangisi qo'yilmadi: {journal.explain(e)} Stop joyida.", 502)
            done.append(f"Take Profit {take:.8g}")
            journal.add(s, u.id, "order", f"Siz Take Profit qo'ydingiz: {take:.8g}", sym)
        s.commit()
        return {"ok": True, "message": ", ".join(done) + " saqlandi"}
    return _act(request, s, b, run)


@router.post("/control/stop")
def stop_all(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    """Favqulodda to'xtatish. Avto-savdo HAR DOIM darhol pauza bo'ladi (PIN'siz — himoya kechikmasin);
    close=true bo'lsa hamma pozitsiya ham yopiladi (amallar yoqilgan va PIN to'g'ri bo'lsa)."""
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    uid, was = u.id, False
    for bot in s.scalars(select(Bot).where(Bot.user_id == uid, Bot.active.is_(True))):
        bot.active, was = False, True
    if was:
        journal.add(s, uid, "stop", "Favqulodda to'xtatish: avto-savdo pauza qilindi")
    s.commit()
    if not b.get("close"):
        return {"ok": True, "paused": True}

    def run(u, x):
        done, bad = [], []
        for raw in x.positions():
            p = {**guard.position(raw), "qty": abs(d(raw["positionAmt"]))}
            try:
                msg = _close(x, p, 100)
                journal.add(s, uid, "order", f"Hammasini yopish: {msg}", p["symbol"])
                (bad if msg.startswith("qisman") else done).append(p["symbol"])
            except (ExchangeError, Refuse) as e:    # bittasi o'tmasa qolganlari baribir yopiladi
                why = journal.explain(e) if isinstance(e, ExchangeError) else "pozitsiyani Binance'da tekshiring"
                journal.add(s, uid, "error", f"yopilmadi: {why}", p["symbol"])
                bad.append(p["symbol"])
            s.commit()
        if bad:
            return JSONResponse({"ok": False, "paused": True, "closed": done, "failed": bad,
                                 "message": f"Yopilmadi: {', '.join(bad)}. Binance ilovasida yoping."}, status_code=502)
        return {"ok": True, "paused": True, "closed": done}
    res = _act(request, s, b, run)
    if isinstance(res, JSONResponse) and res.status_code in (403, 404, 409, 429):       # pozitsiyalar yopilmadi, lekin pauza bajarildi
        why = json.loads(res.body).get("message", "")
        return JSONResponse({"message": f"Avto-savdo to'xtatildi, pozitsiyalar yopilmadi: {why}", "paused": True}, status_code=res.status_code)
    return res


# ------------------------------------------------------------------ likvidatsiya ogohlantirishi (faqat o'qish)
WATCH_SECONDS, WATCH_MAX = 120, 150
_warned: dict[tuple[int, str, str], bool] = {}
_turn = {"after": 0}               # navbat: 150 dan ko'p bo'lsa hamma galma-gal tekshiriladi


def watch(client_for=None, send=None) -> int:
    """Xabarni yoqqan foydalanuvchilarning pozitsiyalari likvidatsiyaga yaqinlashsa bir marta yozadi."""
    client_for, send, sent = client_for or M._key_client, send or au.send_many, 0
    with Session() as s:
        users = [u for u in s.scalars(select(User).where(User.notify_set.is_not(None), User.telegram_id.is_not(None)).order_by(User.id))
                 if journal.prefs(u)["liq"]]
        if len(users) > WATCH_MAX:
            users = ([u for u in users if u.id > _turn["after"]] + [u for u in users if u.id <= _turn["after"]])[:WATCH_MAX]
            _turn["after"] = users[-1].id
        jobs = [(u.id, u.telegram_id, _key(s, u)) for u in users]
        s.expunge_all()
    for uid, chat, k in jobs:
        if k is None or pf.limiter.paused():
            continue
        try:
            ps = [guard.position(p) for p in client_for(k).positions()]
        except (ExchangeError, ValueError) as e:
            if isinstance(e, ExchangeError):
                pf.limiter.seen(e)
            continue
        near = {(uid, p["symbol"], p["side"]): p for p in ps if p["near"]}
        calm = {(uid, p["symbol"], p["side"]) for p in ps if p["left"] is not None and p["left"] > guard.NEAR + .15}
        shut = {k3 for k3 in _warned if k3[0] == uid} - {(uid, p["symbol"], p["side"]) for p in ps}
        for key in calm | shut:
            _warned.pop(key, None)
        for key, p in near.items():
            if key in _warned:
                continue
            _warned[key] = True
            send([chat], f"⚠️ {p['symbol'].removesuffix('USDT')} {p['side']} {p['lev']}x likvidatsiyaga yaqinlashdi.\n"
                         f"Hozirgi narx {p['mark']:.8g}, likvidatsiya {p['liq']:.8g} ({p['liqPct']:g}% qoldi).\n"
                         "Marja qo'shish yoki pozitsiyani kamaytirish — o'zingizning qaroringiz.")
            sent += 1
        time.sleep(0.2)
    return sent


def start() -> threading.Event:
    stop = threading.Event()

    def loop() -> None:
        n = 0
        while not stop.wait(WATCH_SECONDS):
            n += 1
            try:
                watch()
                if n % 720 == 1:
                    with Session() as s:
                        journal.purge(s)
                        s.commit()
            except Exception:  # noqa: BLE001 — kuzatuv xatosi ilovani to'xtatmasin
                log.exception("likvidatsiya kuzatuvi")

    threading.Thread(target=loop, daemon=True, name="liq-watch").start()
    return stop
