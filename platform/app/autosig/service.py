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
from . import telegram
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
        "leverage": int(_env("AUTOSIG_LEVERAGE", "5")),
        "premium": _env("AUTOSIG_PREMIUM", "0") == "1",
        "max_hours": float(_env("AUTOSIG_MAX_HOURS", "48")),          # shuncha vaqtda yopilmasa bozor narxida yopiladi
        "report_hour": int(_env("AUTOSIG_REPORT_HOUR", "21")),
        "tz_hours": float(_env("AUTOSIG_TZ_HOURS", "5")),              # Toshkent
        "post_manual": _env("TELEGRAM_POST_MANUAL", "1") == "1",       # admin qo'lda e'lon qilgan signallar ham kanalga
        "app_url": _env("APP_URL", "").rstrip("/"),
        # strategiya
        "ema_fast": int(_env("AUTOSIG_EMA_FAST", "50")), "ema_slow": int(_env("AUTOSIG_EMA_SLOW", "200")),
        "rsi_period": 14, "rsi_level": float(_env("AUTOSIG_RSI_LEVEL", "50")), "atr_period": 14,
        "atr_mult": float(_env("AUTOSIG_ATR_MULT", "1.5")), "min_stop_pct": float(_env("AUTOSIG_MIN_STOP_PCT", "0.3")),
        "tp_r": [float(x) for x in _env("AUTOSIG_TP_R", "1,2,3").split(",")],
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
    created = []
    for symbol in symbols(cfg):
        if len(open_auto) + len(created) >= cfg["max_open"]:
            break
        if symbol in busy or symbol in recent:
            continue
        try:
            idea = find_signal(symbol, fetch(symbol, cfg["timeframe"]), cfg)
        except (ExchangeError, ValueError, KeyError, IndexError) as e:
            log.warning("%s o'qilmadi: %s", symbol, e)
            continue
        if pace:
            time.sleep(pace)
        if idea is None:
            continue
        sig = _publish(s, idea, cfg)
        if sig:
            created.append(sig)
    return created


def _publish(s, idea, cfg) -> Signal | None:
    """Stop masofasini (ATR) joriy narxga bog'lab signal e'lon qiladi va barcha faol botlarga tarqatadi."""
    try:
        price = eng.public.mark_price(idea.symbol)
        rules = eng.public.rules(idea.symbol)
    except ExchangeError as e:
        log.warning("%s narx olinmadi: %s", idea.symbol, e)
        return None
    risk = abs(idea.entry - idea.stop)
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
    return sig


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
    t = sig.symbol.removesuffix("USDT")
    link = f"\n📲 Ilovada: {cfg['app_url']}/signals" if cfg["app_url"] else ""
    head = f"{'🟢' if sig.side == 'LONG' else '🔴'} ${t} -> {sig.side}"
    auto = sig.note.startswith(AUTO_MARK)
    tag = f"{AUTO_MARK} #{sig.id} | {cfg['timeframe']} | {sig.leverage}x" if auto else f"📢 Signal #{sig.id} | {sig.leverage}x"
    if sig.premium:
        return f"{head}\n★ Premium signal: kirish, stop va targetlar ilovada obunachilarga ochiq.\n\n{tag}{link}"
    risk = abs(sig.entry - sig.stop) / sig.entry * 100
    return "\n".join([head, f"Точка входа: {fmt(sig.entry)}", f"Таргеты: {', '.join(fmt(x) for x in sig.targets)}",
                      f"Стоп: {fmt(sig.stop)}", "", f"{tag} | stop {risk:.2f}%",
                      "⚠️ Moliyaviy maslahat emas. Savdo yuqori xavf bilan bog'liq." + link])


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
                p.msg_id = send(signal_text(sig, cfg))
                sent += p.msg_id is not None
            else:
                p.closed_posted = True   # eski yoki kanalga chiqarilmaydigan signal: keyingi xabarlar ham yo'q
            continue
        if p.msg_id is None:
            continue
        n = tp_count(sig)
        while p.tp_posted < n:
            p.tp_posted += 1
            sent += send(tp_text(sig, p.tp_posted), p.msg_id) is not None
        if sig.closed and not p.closed_posted:
            p.closed_posted = True
            sent += send(close_text(sig), p.msg_id) is not None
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
    log.info("Avto-signal xizmati ishga tushdi (signal: %s, kanal: %s)", config()["enabled"], telegram.configured())
    return stop
