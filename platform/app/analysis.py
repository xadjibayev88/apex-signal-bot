"""Tanga tahlili: shamlar + EMA20/50/200, RSI, ATR, yaqin qo'llab-quvvatlash/qarshilik va umumiy xulosa.

Natija keshlanadi (20 soniya), shuning uchun ko'p foydalanuvchi bir tangani ochsa birja bir marta so'raladi.
"""
from __future__ import annotations

import time

from .autosig.indicators import atr, ema, rsi

TFS = {"15m": "15M", "1h": "1H", "4h": "4H", "1d": "1D"}
_cache: dict[tuple[str, str], tuple[float, dict]] = {}


def _levels(highs: list[float], lows: list[float], price: float, look: int = 3) -> tuple[float | None, float | None]:
    """Eng yaqin swing past (qo'llab-quvvatlash) va swing yuqori (qarshilik)."""
    sup, res = None, None
    n = len(highs)
    for i in range(n - look - 1, look, -1):
        if lows[i] == min(lows[i - look:i + look + 1]) and lows[i] < price and sup is None:
            sup = lows[i]
        if highs[i] == max(highs[i - look:i + look + 1]) and highs[i] > price and res is None:
            res = highs[i]
        if sup is not None and res is not None:
            break
    return sup, res


def analyze(rows: list[list], symbol: str, tf: str) -> dict:
    t = [int(r[0]) // 1000 for r in rows]
    o, h, lo, c = ([float(r[k]) for r in rows] for k in (1, 2, 3, 4))
    v = [float(r[5]) for r in rows]
    e20, e50, e200 = ema(c, 20), ema(c, 50), ema(c, 200)
    r = rsi(c, 14)
    a = atr(h, lo, c, 14)
    i = len(c) - 1
    price = c[i]
    score = 0
    notes = []
    if e200[i]:
        score += 1 if price > e200[i] else -1
        notes.append(f"Narx EMA200 {'ustida' if price > e200[i] else 'ostida'}")
    if e20[i] and e50[i]:
        score += 1 if e20[i] > e50[i] else -1
        notes.append(f"EMA20 {'EMA50 dan yuqori' if e20[i] > e50[i] else 'EMA50 dan past'}")
    rv = r[i] or 50.0
    if rv >= 70:
        notes.append(f"RSI {rv:.0f}: haddan tashqari sotib olingan")
        score -= 1
    elif rv <= 30:
        notes.append(f"RSI {rv:.0f}: haddan tashqari sotilgan")
        score += 1
    else:
        score += 1 if rv > 55 else -1 if rv < 45 else 0
        notes.append(f"RSI {rv:.0f}")
    avg_v = sum(v[-21:-1]) / 20 if len(v) > 21 else 0
    if avg_v and v[i] > 1.5 * avg_v:
        notes.append("Hajm o'rtachadan 1.5x yuqori")
    verdict = ("Kuchli o'sish" if score >= 3 else "O'sish" if score >= 1 else
               "Kuchli pasayish" if score <= -3 else "Pasayish" if score <= -1 else "Neytral")
    sup, res = _levels(h, lo, price)
    line = lambda xs: [{"time": t[k], "value": round(x, 10)} for k, x in enumerate(xs) if x is not None]  # noqa: E731
    return {
        "symbol": symbol, "tf": tf, "price": price,
        "change": (price / c[0] - 1) * 100 if c[0] else 0.0,
        "candles": [{"time": t[k], "open": o[k], "high": h[k], "low": lo[k], "close": c[k]} for k in range(len(c))],
        "volume": [{"time": t[k], "value": v[k], "color": "rgba(0,255,135,.35)" if c[k] >= o[k] else "rgba(242,153,93,.35)"}
                   for k in range(len(c))],
        "ema20": line(e20), "ema50": line(e50), "ema200": line(e200),
        "rsi": round(rv, 1), "atr_pct": round((a[i] or 0) / price * 100, 2) if price else 0.0,
        "support": sup, "resistance": res, "score": score, "verdict": verdict, "notes": notes,
    }


def get(public, symbol: str, tf: str) -> dict:
    tf = tf if tf in TFS else "1h"
    key = (symbol, tf)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 20:
        return hit[1]
    rows = public.klines(symbol, tf, 300)
    if len(rows) < 30:
        raise ValueError("ma'lumot yetarli emas")
    data = analyze(rows, symbol, tf)
    if len(_cache) > 300:
        _cache.clear()
    _cache[key] = (time.time(), data)
    return data
