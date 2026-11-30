"""Ochiq signalni 1 daqiqalik shamlar bo'yicha kuzatish: TP/SL urildimi, qisman yopish, natija.

Bir shamda ham stop, ham target bo'lsa — ehtiyotkorlik bilan stop urildi deb olinadi (statistika bezatilmaydi).
"""
from __future__ import annotations

from .strategy import Candle


def weights(n: int, split: list[float]) -> list[float]:
    w = list(split[:n]) + [0.0] * max(0, n - len(split))
    if sum(w) <= 0:
        w = [1.0] * n
    s = sum(w)
    return [x / s for x in w]


def _move(sig: dict, price: float) -> float:
    sgn = 1 if sig["side"] == "LONG" else -1
    return sgn * (price - sig["entry"]) / sig["entry"] * 100


def _finish(sig: dict, price: float, reason: str, t: int) -> dict:
    w = weights(len(sig["targets"]), sig["tp_split"])
    rest = 1 - sum(w[:sig["hit"]])
    pnl = sum(w[k] * _move(sig, sig["targets"][k]) for k in range(sig["hit"])) + rest * _move(sig, price)
    risk_pct = abs(sig["entry"] - sig["stop"]) / sig["entry"] * 100
    sig.update(status="closed", close_reason=reason, exit=price, closed_at=t,
               pnl_pct=round(pnl, 3), pnl_r=round(pnl / risk_pct, 2) if risk_pct else 0.0)
    return {"type": "closed", "reason": reason, "price": price}


def update(sig: dict, candles: list[Candle], cfg: dict, now_ms: int) -> list[dict]:
    """sig ni joyida o'zgartiradi, sodir bo'lgan hodisalar ro'yxatini qaytaradi."""
    events: list[dict] = []
    long = sig["side"] == "LONG"
    for c in candles:
        if sig["status"] != "open":
            break
        if c.open_time < sig.get("checked_to", sig["opened_at"]):
            continue
        sl_hit = c.low <= sig["sl_now"] if long else c.high >= sig["sl_now"]
        if sl_hit:
            reason = "breakeven" if sig["hit"] and sig["sl_now"] == sig["entry"] else "sl" if not sig["hit"] else "sl_after_tp"
            events.append(_finish(sig, sig["sl_now"], reason, c.close_time))
            break
        while sig["hit"] < len(sig["targets"]):
            tp = sig["targets"][sig["hit"]]
            if not (c.high >= tp if long else c.low <= tp):
                break
            sig["hit"] += 1
            events.append({"type": "tp", "n": sig["hit"], "price": tp})
            if sig["hit"] == len(sig["targets"]):
                events.append(_finish(sig, tp, "tp_all", c.close_time))
                break
            if cfg.get("breakeven_after_tp1", True) and sig["hit"] == 1:
                sig["sl_now"] = sig["entry"]
            elif cfg.get("trail_stop", True) and sig["hit"] >= 2:
                sig["sl_now"] = sig["targets"][sig["hit"] - 2]   # stop oldingi targetga ko'tariladi
        sig["checked_to"] = c.close_time + 1
        sig["last_price"] = c.close
    if sig["status"] == "open" and now_ms - sig["opened_at"] > float(cfg.get("max_hours", 48)) * 3600_000 and candles:
        events.append(_finish(sig, candles[-1].close, "expired", now_ms))
    return events
