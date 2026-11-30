"""Signal strategiyasi: trend (EMA) + impuls (RSI) + volatillik bo'yicha stop (ATR).

LONG: narx EMA200 dan yuqori, EMA50 > EMA200, RSI pastdan 50 ni kesib o'tdi (pullback tugadi), narx EMA50 dan yuqori.
SHORT: ko'zgu shart. Stop = entry ∓ atr_mult × ATR, targetlar = entry ± R × tp_r (R = stopgacha masofa).
Faqat yopilgan shamlar ishlatiladi: signal qayta chizilmaydi (repaint yo'q).
Bu foyda kafolati emas: strategiya oddiy va ochiq, sozlamalardan o'zgartiriladi.
"""
from __future__ import annotations

from dataclasses import dataclass

from .indicators import atr, ema, rsi


@dataclass(frozen=True)
class Candle:
    open_time: int   # ms
    open: float
    high: float
    low: float
    close: float
    close_time: int  # ms


@dataclass(frozen=True)
class Idea:
    symbol: str
    side: str
    entry: float
    stop: float
    targets: tuple[float, ...]
    candle_time: int
    reason: str


def find_signal(symbol: str, candles: list[Candle], p: dict) -> Idea | None:
    slow = int(p.get("ema_slow", 200))
    if len(candles) < slow + 2:
        return None
    c = [x.close for x in candles]
    e_fast, e_slow = ema(c, int(p.get("ema_fast", 50))), ema(c, slow)
    r = rsi(c, int(p.get("rsi_period", 14)))
    a = atr([x.high for x in candles], [x.low for x in candles], c, int(p.get("atr_period", 14)))
    i = len(candles) - 1
    if None in (e_fast[i], e_slow[i], r[i], r[i - 1], a[i]) or not a[i]:
        return None
    level = float(p.get("rsi_level", 50))
    price = c[i]
    side = None
    if price > e_slow[i] and e_fast[i] > e_slow[i] and price > e_fast[i] and r[i - 1] < level <= r[i]:
        side = "LONG"
    elif price < e_slow[i] and e_fast[i] < e_slow[i] and price < e_fast[i] and r[i - 1] > (100 - level) >= r[i]:
        side = "SHORT"
    if side is None:
        return None
    risk = float(p.get("atr_mult", 1.5)) * a[i]
    if risk / price * 100 < float(p.get("min_stop_pct", 0.3)):   # juda yaqin stop — shovqindan urilib ketadi
        risk = price * float(p.get("min_stop_pct", 0.3)) / 100
    sgn = 1 if side == "LONG" else -1
    tps = tuple(price + sgn * risk * float(k) for k in p.get("tp_r", [1, 2, 3]))
    return Idea(symbol, side, price, price - sgn * risk, tps, candles[i].open_time,
                f"EMA{p.get('ema_fast', 50)}/{slow} trend, RSI {r[i]:.0f}, ATR {a[i] / price * 100:.2f}%")
