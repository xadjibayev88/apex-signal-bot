"""Strategiyalar: ilovaning ikkita haqiqiy signal manbasi va ularning yopilgan signallardan hisoblangan statistikasi."""
from __future__ import annotations

from datetime import datetime, timezone

from .copyset import SOURCES, source_of

SIZE = 0.10          # hisobiy balans: har signalga balansning 10% i marja (sim_start bilan bir xil)
CURVE = 60


def _aware(t: datetime) -> datetime:
    return t.replace(tzinfo=timezone.utc) if t.tzinfo is None else t


def _stats(rows: list) -> dict:
    """rows — yopilish tartibidagi signallar. Natija — marjaga nisbatan % (yelka va komissiya bilan)."""
    res = [g.result_pct or 0.0 for g in rows]
    win, loss = [r for r in res if r > 0.0001], [r for r in res if r < -0.0001]
    bal, peak, dd, curve = 100.0, 100.0, 0.0, [100.0]
    for r in res:
        bal = max(0.0, bal * (1 + SIZE * r / 100))
        peak = max(peak, bal)
        dd = max(dd, (peak - bal) / peak * 100)
        curve.append(round(bal, 2))
    hold = [(_aware(g.closed) - _aware(g.created)).total_seconds() / 3600 for g in rows]
    n = len(res)
    return {"n": n, "w": len(win), "l": len(loss), "wr": round(len(win) / n * 100) if n else None,
            "avg": round(sum(res) / n, 1) if n else None,
            "avgWin": round(sum(win) / len(win), 1) if win else None, "avgLoss": round(sum(loss) / len(loss), 1) if loss else None,
            "pf": round(sum(win) / -sum(loss), 2) if loss and win else None,
            "ret": round(bal - 100, 1), "dd": round(dd, 1), "curve": curve[-CURVE:],
            "holdH": round(sum(hold) / n, 1) if n else None,
            "long": sum(1 for g in rows if g.side == "LONG"), "short": sum(1 for g in rows if g.side == "SHORT")}


def build(signals: list, base_of) -> list[dict]:
    out = []
    for sid in SOURCES:
        mine = [g for g in signals if source_of(g.note) == sid]
        closed = sorted((g for g in mine if g.closed is not None), key=lambda g: _aware(g.closed))
        coins: dict[str, int] = {}
        for g in mine:
            coins[base_of(g.symbol)] = coins.get(base_of(g.symbol), 0) + 1
        first = min((_aware(g.created) for g in mine), default=None)
        lev = max((g.leverage for g in mine[-20:]), default=None)
        out.append({"id": sid, "open": len(mine) - len(closed), "since": int(first.timestamp() * 1000) if first else None,
                    "leverage": lev, "coins": [k for k, _ in sorted(coins.items(), key=lambda x: -x[1])[:5]], **_stats(closed)})
    return out
