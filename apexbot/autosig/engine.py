"""Avto-signal dvigateli: bozorni skanerlaydi, ochiq signallarni kuzatadi, kanalga va ilovaga chiqaradi.

Bozor ma'lumoti Binance USDT-M Futures ochiq API'sidan (kalit kerak emas). Telegramga yozish mavjud Telethon
sessiyasi orqali (bot.py dagi client), shuning uchun alohida bot token kerak emas.
"""
from __future__ import annotations

import asyncio
import logging
import time
from decimal import ROUND_HALF_UP, Decimal

from . import messages, stats, tracker
from .store import Store
from .strategy import Candle, find_signal

log = logging.getLogger("apexbot.autosig")

DEFAULTS = {
    "enabled": False,
    "channel": "",               # signal va natijalar shu kanalga yoziladi (sessiya hisobingiz admin bo'lsin)
    "symbols": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT", "TONUSDT", "LINKUSDT",
                "AVAXUSDT", "SUIUSDT"],
    "timeframe": "15m",
    "poll_seconds": 60,
    "max_open": 5,
    "cooldown_bars": 8,          # signal yopilgach shu ticker bo'yicha shuncha sham kutiladi
    "ema_fast": 50, "ema_slow": 200, "rsi_period": 14, "rsi_level": 50, "atr_period": 14,
    "atr_mult": 1.5, "min_stop_pct": 0.3, "tp_r": [1, 2, 3], "tp_split": [50, 30, 20],
    "breakeven_after_tp1": True, "trail_stop": True,
    "max_hours": 48,             # shuncha soatda yopilmasa bozor narxida yopiladi
    "leverage": 1,               # faqat xabarlarda "x10 bilan" hisob ko'rsatish uchun; 1 = ko'rsatilmaydi
    "trade_own_signals": False,  # True: o'z kanalingizdagi avto-signallarni executor ham oladi (dry/live rejimga qarab)
    "daily_report_hour": 21,     # mahalliy vaqt bo'yicha kunlik statistika (soat)
    "tz_hours": 5,               # Toshkent
    "webapp": {"enabled": True, "host": "0.0.0.0", "port": 8787},
}

TF_MS = {"1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000,
         "2h": 7_200_000, "4h": 14_400_000}


def settings(cfg: dict) -> dict:
    user = cfg.get("autosig") or {}
    out = {**DEFAULTS, **user, "webapp": {**DEFAULTS["webapp"], **(user.get("webapp") or {})}}
    if out["timeframe"] not in TF_MS:
        raise ValueError("autosig.timeframe: " + ", ".join(TF_MS))
    if out["enabled"] and not out["channel"]:
        raise ValueError("autosig yoqilgan, lekin channel yozilmagan")
    if len(out["tp_r"]) < 1 or any(float(r) <= 0 for r in out["tp_r"]):
        raise ValueError("autosig.tp_r musbat sonlar ro'yxati bo'lsin")
    return out


def to_candles(rows: list[list]) -> list[Candle]:
    return [Candle(int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), int(r[6])) for r in rows]


def round_tick(x: float, tick) -> float:
    if not tick:
        return float(f"{x:.6g}")
    t = Decimal(str(tick))
    return float((Decimal(str(x)) / t).quantize(Decimal(1), ROUND_HALF_UP) * t)


class Engine:
    def __init__(self, cfg: dict, market, store: Store):
        self.cfg, self.market, self.store = cfg, market, store

    # ---------------------------------------------------------------- sinxron qadam (thread ichida)
    def step(self, now_ms: int | None = None) -> list[tuple]:
        """Bitta aylanish. Qaytadi: [("new", sig) | ("event", sig, ev)]. Tarmoq xatosi bitta tickerni o'tkazib yuboradi."""
        now_ms = now_ms or int(time.time() * 1000)
        out: list[tuple] = []
        for sig in list(self.store.data["open"]):
            try:
                start = sig.get("checked_to", sig["opened_at"])
                candles = [c for c in to_candles(self.market.klines(sig["symbol"], "1m", 1000, start)) if c.close_time < now_ms]
            except Exception as e:  # noqa: BLE001
                log.warning("%s kuzatilmadi: %s", sig["symbol"], e)
                continue
            for ev in tracker.update(sig, candles, self.cfg, now_ms):
                out.append(("event", sig, ev))
            if sig["status"] == "closed":
                self.store.close(sig)
                self.store.data["cooldown"][sig["symbol"]] = now_ms + self.cfg["cooldown_bars"] * TF_MS[self.cfg["timeframe"]]
        if not self.store.data.get("paused"):
            out += self._scan(now_ms)
        self.store.save()
        return out

    def _scan(self, now_ms: int) -> list[tuple]:
        out = []
        tf = self.cfg["timeframe"]
        busy = {s["symbol"] for s in self.store.data["open"]}
        for symbol in self.cfg["symbols"]:
            if len(self.store.data["open"]) >= self.cfg["max_open"]:
                break
            if symbol in busy or self.store.data["cooldown"].get(symbol, 0) > now_ms:
                continue
            try:
                candles = [c for c in to_candles(self.market.klines(symbol, tf, 400)) if c.close_time < now_ms]
            except Exception as e:  # noqa: BLE001
                log.warning("%s o'qilmadi: %s", symbol, e)
                continue
            if not candles or self.store.data["last_bar"].get(symbol) == candles[-1].open_time:
                continue
            self.store.data["last_bar"][symbol] = candles[-1].open_time
            idea = find_signal(symbol, candles, self.cfg)
            if idea is None:
                continue
            sig = self._open(idea, candles[-1])
            if sig:
                out.append(("new", sig))
        return out

    def _open(self, idea, bar: Candle) -> dict | None:
        try:
            rules = self.market.rules(idea.symbol)
        except Exception:  # noqa: BLE001
            rules = None
        tick = getattr(rules, "tick", None)
        entry, stop = round_tick(idea.entry, tick), round_tick(idea.stop, tick)
        targets = [round_tick(t, tick) for t in idea.targets]
        if entry == stop or len(set(targets)) != len(targets) or entry in targets:
            return None
        rr = round(abs(targets[-1] - entry) / abs(entry - stop), 2)
        sig = {"id": self.store.new_id(), "symbol": idea.symbol, "side": idea.side, "tf": self.cfg["timeframe"],
               "entry": entry, "stop": stop, "sl_now": stop, "targets": targets, "tp_split": list(self.cfg["tp_split"]),
               "rr": rr, "reason": idea.reason, "hit": 0, "status": "open", "leverage": int(self.cfg["leverage"]),
               "opened_at": bar.close_time + 1, "last_price": entry, "msg_id": None}
        self.store.data["open"].append(sig)
        return sig

    def report(self, title: str, period: str = "day") -> str:
        snap = self.store.snapshot()
        return messages.stats_text(title, stats.periods(snap["closed"])[period], len(snap["open"]), int(self.cfg["leverage"]))

    def due_report(self) -> str | None:
        now = messages.local_now(float(self.cfg["tz_hours"]))
        key = now.date().isoformat()
        if now.hour < int(self.cfg["daily_report_hour"]) or self.store.data.get("last_report") == key:
            return None
        self.store.data["last_report"] = key
        self.store.save()
        text = self.report(f"Kunlik hisobot {now:%d.%m.%Y}", "day")
        if now.weekday() == 6:   # yakshanba: haftalik ham
            text += "\n\n" + self.report("Haftalik hisobot", "week")
        return text


# ---------------------------------------------------------------- asinxron halqa (bot.py dan chaqiriladi)
async def run(client, engine: Engine, notify) -> None:
    channel = engine.cfg["channel"]

    async def post(text: str, reply_to: int | None = None) -> int | None:
        try:
            msg = await client.send_message(channel, text, reply_to=reply_to)
            return msg.id
        except Exception as e:  # noqa: BLE001
            log.error("Kanalga yozilmadi: %s", type(e).__name__)
            await notify(f"⚠️ Avto-signal kanalga yozilmadi ({type(e).__name__}). Sessiya hisobingiz {channel} da admin ekanini tekshiring.")
            return None

    while True:
        try:
            actions = await asyncio.to_thread(engine.step)
            for a in actions:
                sig = a[1]
                if a[0] == "new":
                    sig["msg_id"] = await post(messages.signal_text(sig))
                else:
                    await post(messages.event_text(sig, a[2]), sig.get("msg_id"))
            if actions:
                await asyncio.to_thread(engine.store.save)
            text = await asyncio.to_thread(engine.due_report)
            if text:
                await post(text)
        except Exception as e:  # noqa: BLE001 — halqa hech qachon to'xtab qolmasin
            log.exception("autosig xato: %s", e)
        await asyncio.sleep(int(engine.cfg["poll_seconds"]))
