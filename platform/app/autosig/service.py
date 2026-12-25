"""Avto-signal xizmati: skanerlash -> Signal + botlarga tarqatish, kanalga e'lon, TP/yopilish xabarlari, kunlik hisobot.

TP/SL kuzatuvi platformaning o'z dvigatelida (engine.tick, har 5 soniya, reference savdo orqali) — bu yerda
faqat holat o'zgarishi kanalga chiqariladi. Shu sabab ilovadagi natija va kanaldagi natija doim bir xil.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from .. import engine as eng
from ..binance import ExchangeError
from ..db import Session, Signal, Trade, now
from ..sizing import d, round_tick
from .. import sigcard
from . import relink, telegram
from .models import AutoState, SignalPost
from .strategy import Candle, find_signal

log = logging.getLogger("apex.autosig")
TF_MIN = {"5m": 5, "15m": 15, "30m": 30, "1h": 60, "2h": 120, "4h": 240}
AUTO_MARK = "🤖 Avto-signal"


def _env(name, default):
    return os.environ.get(name, default)


def config() -> dict:
    tf = _env("AUTOSIG_TIMEFRAME", "15m")
    return {
        "enabled": _env("AUTOSIG_ENABLED", "1") == "1",          # standart yoqilgan; o'chirish: AUTOSIG_ENABLED=0
        # bo'sh = kapitalizatsiya bo'yicha top-200 (engine.universe); aks holda vergul bilan ro'yxat
        "symbols": [x.strip().upper() for x in _env("AUTOSIG_SYMBOLS", "").split(",") if x.strip()],
        "timeframe": tf if tf in TF_MIN else "15m",
        "interval": int(_env("AUTOSIG_INTERVAL_SECONDS", "60")),
        "max_open": int(_env("AUTOSIG_MAX_OPEN", "10")),
        "cooldown_min": int(_env("AUTOSIG_COOLDOWN_MINUTES", "120")),   # bitta juftlikda signallar orasidagi minimal vaqt
        "leverage": int(_env("AUTOSIG_LEVERAGE", "20")),
        # egasi 2026-12-17: qat'iy stop — marjaning shu ulushi (20x da 0.5 → narxdan 2.5%); 0 = ATR stopi
        "stop_margin": float(_env("AUTOSIG_STOP_MARGIN", "0.5")),
        "premium": _env("AUTOSIG_PREMIUM", "0") == "1",
        "max_hours": float(_env("AUTOSIG_MAX_HOURS", "48")),          # shuncha vaqtda yopilmasa bozor narxida yopiladi
        "report_hour": int(_env("AUTOSIG_REPORT_HOUR", "21")),
        "tz_hours": float(_env("AUTOSIG_TZ_HOURS", "5")),              # Toshkent
        "post_manual": _env("TELEGRAM_POST_MANUAL", "1") == "1",       # admin qo'lda e'lon qilgan signallar ham kanalga
        "app_url": (_env("APP_URL", "") or _env("PUBLIC_URL", "")).rstrip("/"),
        # strategiya
        "ema_fast": int(_env("AUTOSIG_EMA_FAST", "50")), "ema_slow": int(_env("AUTOSIG_EMA_SLOW", "200")),
        "rsi_period": 14, "rsi_level": float(_env("AUTOSIG_RSI_LEVEL", "50")), "atr_period": 14,
        "atr_mult": float(_env("AUTOSIG_ATR_MULT", "1.5")), "min_stop_pct": float(_env("AUTOSIG_MIN_STOP_PCT", "0.3")),
        "tp_r": [float(x) for x in _env("AUTOSIG_TP_R", "1,1.5,2").split(",")],   # 3 TP, oxirgisi 1:2 (50/30/20 yopiladi)
        # sifat: kuniga ko'pi bilan N ta signal, orasida kamida M daqiqa, faqat eng kuchli nomzod
        "daily_max": int(_env("AUTOSIG_DAILY_MAX", "4")),
        "min_gap_min": int(_env("AUTOSIG_MIN_GAP_MINUTES", "150")),
        "min_strength": float(_env("AUTOSIG_MIN_STRENGTH", "1.0")),
        "htf": _env("AUTOSIG_HTF", "1h"),
    }


def _aware(t: datetime | None) -> datetime | None:
    return t.replace(tzinfo=timezone.utc) if t is not None and t.tzinfo is None else t


# ---------------------------------------------------------------- skanerlash
def klines(symbol: str, tf: str, limit: int = 300) -> list[Candle]:
    rows = eng.public.klines(symbol, tf, limit)
    ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    return [Candle(int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), int(r[6])) for r in rows if int(r[6]) < ms]


_last_bar = {"t": -1}


def bar_closed(cfg: dict) -> bool:
    """Har yangi yopilgan sham uchun bitta to'liq skaner (200 juftlikni har daqiqada so'ramaslik uchun)."""
    step = TF_MIN[cfg["timeframe"]] * 60
    bar = int(datetime.now(timezone.utc).timestamp()) // step
    if bar == _last_bar["t"]:
        return False
    _last_bar["t"] = bar
    return True


def symbols(cfg: dict) -> list[str]:
    return cfg["symbols"] or eng.universe.get()


def scan(s, cfg: dict, fetch=klines, pace: float = 0.0) -> list[Signal]:
    """Yangi signallar: ochiq signali yo'q, cooldown tugagan juftliklar, ochiq avto-signallar limiti ichida."""
    open_auto = list(s.scalars(select(Signal).where(Signal.closed.is_(None), Signal.note.startswith(AUTO_MARK))))
    busy = {g.symbol for g in s.scalars(select(Signal).where(Signal.closed.is_(None)))}
    since = now() - timedelta(minutes=cfg["cooldown_min"])
    recent = {g.symbol for g in s.scalars(select(Signal).where(Signal.created >= since))}
    if len(open_auto) >= cfg["max_open"] or not quota_ok(s, cfg):
        return []
    cands = []
    for symbol in symbols(cfg):
        if symbol in busy or symbol in recent:
            continue
        try:
            candles = fetch(symbol, cfg["timeframe"])
            idea = find_signal(symbol, candles, cfg)
        except (ExchangeError, ValueError, KeyError, IndexError) as e:
            log.warning("%s o'qilmadi: %s", symbol, e)
            continue
        if pace:
            time.sleep(pace)
        if idea is None:
            continue
        st = strength(candles, cfg)
        if st >= cfg["min_strength"]:
            cands.append((st, idea))
    # eng kuchli nomzoddan boshlab: katta vaqt oralig'idagi trend ham shu tomonga bo'lsa — bitta signal
    for st, idea in sorted(cands, key=lambda x: -x[0])[:8]:
        try:
            if not htf_agrees(idea, fetch(idea.symbol, cfg["htf"]), cfg):
                continue
        except (ExchangeError, ValueError, KeyError, IndexError):
            continue
        sig = _publish(s, idea, cfg)
        if sig:
            log.info("Tanlangan nomzod %s (kuch %.2f, jami %s ta)", idea.symbol, st, len(cands))
            return [sig]
    return []


def _local_midnight_utc(cfg: dict) -> datetime:
    local = datetime.now(timezone.utc) + timedelta(hours=cfg["tz_hours"])
    return local.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(hours=cfg["tz_hours"])


def quota_ok(s, cfg: dict) -> bool:
    """Kunlik limit (Toshkent vaqti bo'yicha) va signallar orasidagi minimal oraliq."""
    autos = [g for g in s.scalars(select(Signal).where(Signal.created >= _local_midnight_utc(cfg) - timedelta(days=1)))
             if g.note.startswith(AUTO_MARK)]
    today = [g for g in autos if _aware(g.created) >= _local_midnight_utc(cfg)]
    if len(today) >= cfg["daily_max"]:
        return False
    last = max((_aware(g.created) for g in autos), default=None)
    return last is None or datetime.now(timezone.utc) - last >= timedelta(minutes=cfg["min_gap_min"])


def strength(candles: list[Candle], cfg: dict) -> float:
    """Trend kuchi: |EMA tez - EMA sekin| / ATR. Qancha katta bo'lsa trend shuncha aniq."""
    from .indicators import atr, ema
    c = [x.close for x in candles]
    f, sl = ema(c, cfg["ema_fast"]), ema(c, cfg["ema_slow"])
    a = atr([x.high for x in candles], [x.low for x in candles], c, cfg["atr_period"])
    if not (f[-1] and sl[-1] and a[-1]):
        return 0.0
    return abs(f[-1] - sl[-1]) / a[-1]


def htf_agrees(idea, candles: list[Candle], cfg: dict) -> bool:
    """Katta vaqt oralig'ida (standart 1h) narx EMA50 ning shu tomonida va EMA50 EMA200 ning shu tomonida."""
    from .indicators import ema
    c = [x.close for x in candles]
    if len(c) < 60:
        return False
    e50 = ema(c, 50)[-1]
    e200 = ema(c, 200)[-1] if len(c) >= 200 else None
    if idea.side == "LONG":
        return c[-1] > e50 and (e200 is None or e50 > e200)
    return c[-1] < e50 and (e200 is None or e50 < e200)


def _publish(s, idea, cfg) -> Signal | None:
    """Stop masofasini (ATR) joriy narxga bog'lab signal e'lon qiladi va barcha faol botlarga tarqatadi."""
    try:
        price = eng.public.mark_price(idea.symbol)
        rules = eng.public.rules(idea.symbol)
    except ExchangeError as e:
        log.warning("%s narx olinmadi: %s", idea.symbol, e)
        return None
    risk = abs(idea.entry - idea.stop)
    if cfg.get("stop_margin", 0) > 0:   # qat'iy stop: yelkada marjaning stop_margin ulushi (20x, 0.5 → 2.5%)
        risk = price * cfg["stop_margin"] / cfg["leverage"]
    sgn = 1 if idea.side == "LONG" else -1
    tick = rules.tick if rules else None
    rnd = (lambda x: float(round_tick(d(x), tick))) if tick else (lambda x: float(f"{x:.6g}"))
    stop = rnd(price - sgn * risk)
    targets = [rnd(price + sgn * risk * k) for k in cfg["tp_r"]]
    try:
        targets = eng.validate(idea.side, price, stop, targets, cfg["leverage"])
    except eng.TradeError as e:
        log.info("%s signal o'tkazib yuborildi: %s", idea.symbol, e)
        return None
    sig = Signal(symbol=idea.symbol, side=idea.side, entry=price, targets=targets, stop=stop, leverage=cfg["leverage"],
                 premium=cfg["premium"], note=f"{AUTO_MARK} · {cfg['timeframe']} · {idea.reason}")
    s.add(sig)
    s.flush()
    try:
        res = eng.broadcast_signal(s, sig)
    except eng.TradeError as e:
        log.warning("%s tarqatilmadi: %s", idea.symbol, e)
        s.delete(sig)
        s.flush()
        return None
    log.info("Avto-signal #%s %s %s: %s ta botda ochildi", sig.id, sig.symbol, sig.side, res["opened"])
    notify_users(s, sig, cfg)
    return sig


def notify_users(s, sig: Signal, cfg: dict) -> None:
    """Telegram bilan kirgan foydalanuvchilarga botda shaxsiy xabar (Premium signal faqat obunachilarga)."""
    from .. import auth as au
    from ..billing import is_premium
    from ..db import User
    users = s.scalars(select(User).where(User.telegram_id.is_not(None), User.tg_notify.is_(True)))
    ids = [u.telegram_id for u in users if not sig.premium or is_premium(s, u)]
    au.send_many(ids, signal_text(sig, cfg) + "\n\n🔕 O'chirish: /stop")


def expire(s, cfg: dict) -> None:
    """max_hours dan oshgan avto-signallarni bozor narxida yopadi (admin «Signalni yopish» bilan bir xil)."""
    limit = now() - timedelta(hours=cfg["max_hours"])
    for sig in s.scalars(select(Signal).where(Signal.closed.is_(None), Signal.note.startswith(AUTO_MARK))):
        if _aware(sig.created) > limit:
            continue
        for t in s.scalars(select(Trade).where(Trade.signal_id == sig.id, Trade.status == "open")):
            try:
                eng.close_trade(s, t, note="vaqt tugadi")
            except (ExchangeError, ValueError) as e:
                log.warning("#%s savdo yopilmadi: %s", sig.id, e)
        ref = s.scalar(select(Trade).where(Trade.signal_id == sig.id, Trade.mode == "reference"))
        if ref:
            eng._sync_signal(s, ref)
        sig.closed = sig.closed or now()


# ---------------------------------------------------------------- kanal xabarlari
def fmt(x: float) -> str:
    return f"{x:.2f}" if x >= 1000 else (f"{x:.6g}" if x >= 1 else f"{x:.8f}".rstrip("0").rstrip("."))


def tp_count(sig: Signal) -> int:
    return int(sig.status[2:]) if sig.status.startswith("tp") and sig.status[2:].isdigit() else 0


def signal_text(sig: Signal, cfg: dict) -> str:
    """Kanal/bot uchun signal shakli:
    🟢 $WLD -> LONG / ❇️Kirish nuqtasi / ✅Take Profit / 🛑Stop Loss / 🤖Signal #16 | 15M | 20x | stop 1.2%"""
    t = sig.symbol.removesuffix("USDT")
    head = f"{'🟢' if sig.side == 'LONG' else '🔴'} ${t} -> {sig.side}"
    auto = sig.note.startswith(AUTO_MARK)
    risk = abs(sig.entry - sig.stop) / sig.entry * 100 if sig.entry else 0.0
    tf = f" | {cfg['timeframe'].upper()}" if auto else ""
    tag = f"🤖Signal #{sig.id}{tf} | {sig.leverage}x | stop {risk:.2f}%"
    link = f"\n\n📲 {cfg['app_url']}/signals" if cfg.get("app_url") else ""
    if sig.premium:
        return f"{head}\n⭐ Premium signal: kirish, TP va SL ilovada obunachilarga ochiq.\n\n{tag}{link}"
    return "\n".join([head, f"❇️Kirish nuqtasi : {fmt(sig.entry)}",
                      "✅Take Profit:", *(fmt(x) for x in sig.targets),
                      f"🛑Stop Loss: {fmt(sig.stop)}", "", tag]) + link


def tp_text(sig: Signal, n: int) -> str:
    t = sig.symbol.removesuffix("USDT")
    price = "" if sig.premium and not sig.closed else f" ({fmt(sig.targets[n - 1])})"
    be = "\nStop kirish narxiga ko'chirildi (zararsiz)." if n == 1 and n < len(sig.targets) else ""
    return f"✅ #{sig.id} ${t} {sig.side}: Target {n}{price} olindi!{be}"


def close_text(sig: Signal) -> str:
    t = sig.symbol.removesuffix("USDT")
    n = tp_count(sig)
    if n == len(sig.targets):
        why = "🎯 Barcha targetlar olindi"
    elif n:
        why = f"🔒 TP{n} olingandan keyin qolgani zararsiz stopda yopildi"
    elif sig.status == "stopped":
        why = "🛑 Stop urildi"
    else:
        why = "⌛ Yopildi (bozor narxida)"
    r = sig.result_pct
    icon = "💰" if r > 0 else "🔻" if r < 0 else "⚖️"
    mins = int((_aware(sig.closed) - _aware(sig.created)).total_seconds() // 60) if sig.closed else 0
    dur = f"{mins // 60} soat {mins % 60} daqiqa" if mins >= 60 else f"{mins} daqiqa"
    return f"{icon} #{sig.id} ${t} {sig.side} yopildi\n{why}\nNatija: {r:+.2f}% ({sig.leverage}x, marjaga nisbatan)\nDavomiyligi: {dur}"


def repost_results(s) -> int:
    """REPOST_RESULTS=74,75 — uzilish paytida kanalga chiqmay qolgan natijalar. Har signal faqat bir marta qayta navbatga qo'yiladi,
    o'zgaruvchi serverda qolib ketsa ham takrorlanmaydi. Yuborishni sync_posts bajaradi."""
    n = 0
    for x in _env("REPOST_RESULTS", "").split(","):
        if not x.strip().isdigit():
            continue
        key, p = f"repost:{int(x)}", s.get(SignalPost, int(x))
        if p is None or p.msg_id is None or s.get(AutoState, key):
            continue
        p.tp_posted, p.closed_posted = 0, False
        s.add(AutoState(key=key, value="1"))
        n += 1
    return n


def _post(send, text: str, sig: Signal, reply_to: int | None = None, closed: bool = False) -> int | None:
    """Signal va natija kanalga sham grafikli rasm bilan chiqadi; rasm chizilmasa — avvalgidek matn."""
    blob = sigcard.make(sig, "uz", closed, sig.note.startswith(AUTO_MARK)) if send is telegram.send and telegram.configured() else None
    if blob:
        return send(text, reply_to, photo=blob)
    return send(text, reply_to) if reply_to else send(text)


def sync_posts(s, cfg: dict, send=telegram.send) -> int:
    """Yangi signallarni, TP va yopilishlarni kanalga chiqaradi. Yuborilgan xabarlar soni qaytadi."""
    sent = 0
    fresh = now() - timedelta(minutes=15)
    window = now() - timedelta(days=3)
    posts = {p.signal_id: p for p in s.scalars(select(SignalPost))}
    for sig in s.scalars(select(Signal).where(Signal.created >= window).order_by(Signal.id)):
        p = posts.get(sig.id)
        if p is None:
            auto = sig.note.startswith(AUTO_MARK)
            p = SignalPost(signal_id=sig.id, auto=auto, tp_posted=0, closed_posted=False)
            s.add(p)
            if _aware(sig.created) >= fresh and (auto or cfg["post_manual"]):
                p.msg_id = _post(send, signal_text(sig, cfg), sig)
                sent += p.msg_id is not None
            else:
                p.closed_posted = True   # eski yoki kanalga chiqarilmaydigan signal: keyingi xabarlar ham yo'q
            continue
        if p.msg_id is None:             # yuborilmay qolgan: signal hali yangi bo'lsa qayta uriniladi
            if not p.closed_posted and not sig.closed and _aware(sig.created) >= fresh and (p.auto or cfg["post_manual"]):
                p.msg_id = _post(send, signal_text(sig, cfg), sig)
                sent += p.msg_id is not None
            continue
        n = tp_count(sig)
        while p.tp_posted < n:
            if send(tp_text(sig, p.tp_posted + 1), p.msg_id) is None:
                break                    # ketmadi: keyingi aylanishda shu joydan davom etadi
            p.tp_posted += 1
            sent += 1
        if sig.closed and not p.closed_posted and p.tp_posted >= n and _post(send, close_text(sig), sig, p.msg_id, closed=True) is not None:
            p.closed_posted = True
            sent += 1
    return sent


# ---------------------------------------------------------------- statistika
def period_stats(s, days: float | None = None, auto_only: bool = False) -> dict:
    q = select(Signal).where(Signal.closed.is_not(None))
    if days is not None:
        q = q.where(Signal.closed >= now() - timedelta(days=days))
    rows = [g for g in s.scalars(q) if not auto_only or g.note.startswith(AUTO_MARK)]
    wins = [g for g in rows if g.result_pct > 0.0001]
    losses = [g for g in rows if g.result_pct < -0.0001]
    n = len(rows)
    return {"total": n, "wins": len(wins), "losses": len(losses), "breakeven": n - len(wins) - len(losses),
            "winrate": round(len(wins) / n * 100, 1) if n else 0.0,
            "sum_pct": round(sum(g.result_pct for g in rows), 2),
            "avg_pct": round(sum(g.result_pct for g in rows) / n, 2) if n else 0.0,
            "best": round(max((g.result_pct for g in rows), default=0.0), 2),
            "worst": round(min((g.result_pct for g in rows), default=0.0), 2)}


def all_stats(s) -> dict:
    return {"day": period_stats(s, 1), "week": period_stats(s, 7), "month": period_stats(s, 30), "all": period_stats(s),
            "open": len(list(s.scalars(select(Signal.id).where(Signal.closed.is_(None)))))}


def report_text(title: str, st: dict, open_n: int) -> str:
    if not st["total"]:
        return f"📊 {title}\nYopilgan signal yo'q. Ochiq: {open_n}"
    return (f"📊 {title}\nSignallar: {st['total']} | ✅ {st['wins']} | ❌ {st['losses']} | ⚖️ {st['breakeven']}\n"
            f"Win rate: {st['winrate']}%\nJami: {st['sum_pct']:+.2f}% | o'rtacha {st['avg_pct']:+.2f}% (marjaga nisbatan)\n"
            f"Eng yaxshi {st['best']:+.2f}% | eng yomon {st['worst']:+.2f}%\nOchiq signallar: {open_n}")


def due_report(s, cfg: dict) -> str | None:
    local = datetime.now(timezone.utc) + timedelta(hours=cfg["tz_hours"])
    if local.hour < cfg["report_hour"]:
        return None
    row = s.get(AutoState, "last_report")
    key = local.date().isoformat()
    if row and row.value == key:
        return None
    if row is None:
        row = AutoState(key="last_report")
        s.add(row)
    row.value = key
    st = all_stats(s)
    text = report_text(f"Kunlik hisobot {local:%d.%m.%Y}", st["day"], st["open"])
    if local.weekday() == 6:
        text += "\n\n" + report_text("Haftalik hisobot", st["week"], st["open"])
    if cfg["app_url"]:
        text += f"\n\n📲 Barcha natijalar: {cfg['app_url']}/signals"
    return text


# ---------------------------------------------------------------- halqa
def step(cfg: dict | None = None) -> None:
    cfg = cfg or config()
    with Session() as s:
        if cfg["enabled"]:
            expire(s, cfg)
            if bar_closed(cfg):
                n = len(scan(s, cfg, pace=0.1))
                log.info("Skaner: %s ta juftlik, %s ta yangi signal (manba %s)", len(symbols(cfg)), n, eng.public.source)
            s.commit()
        if telegram.configured():
            repost_results(s)
            sync_posts(s, cfg)
            text = due_report(s, cfg) if cfg["enabled"] else None
            s.commit()
            if text:
                telegram.send(text)


def _loop(stop: threading.Event) -> None:
    while not stop.is_set():
        cfg = config()
        try:
            step(cfg)
        except Exception:  # noqa: BLE001 — xizmat to'xtab qolmasin
            log.exception("autosig xato")
        stop.wait(cfg["interval"])


def start() -> threading.Event | None:
    if not (config()["enabled"] or telegram.configured()):
        return None
    stop = threading.Event()
    threading.Thread(target=_loop, args=(stop,), daemon=True, name="autosig").start()
    if _env("FIX_CHANNEL_LINKS", "") == "1":
        threading.Thread(target=relink.run, args=(stop, config()["app_url"]), daemon=True, name="relink").start()
    log.info("Avto-signal xizmati ishga tushdi (signal: %s, kanal: %s)", config()["enabled"], telegram.configured())
    return stop
