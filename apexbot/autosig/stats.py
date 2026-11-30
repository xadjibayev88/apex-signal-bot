"""Yopilgan signallar statistikasi."""
from __future__ import annotations

import time


def summarize(closed: list[dict], since_ms: int | None = None) -> dict:
    rows = [s for s in closed if since_ms is None or s.get("closed_at", 0) >= since_ms]
    wins = [s for s in rows if s["pnl_pct"] > 0.001]
    losses = [s for s in rows if s["pnl_pct"] < -0.001]
    n = len(rows)
    by_reason: dict[str, int] = {}
    for s in rows:
        by_reason[s["close_reason"]] = by_reason.get(s["close_reason"], 0) + 1
    return {
        "total": n, "wins": len(wins), "losses": len(losses), "breakeven": n - len(wins) - len(losses),
        "win_rate": round(len(wins) / n * 100, 1) if n else 0.0,
        "tp1_rate": round(sum(1 for s in rows if s["hit"] >= 1) / n * 100, 1) if n else 0.0,
        "pnl_pct": round(sum(s["pnl_pct"] for s in rows), 2),
        "pnl_r": round(sum(s["pnl_r"] for s in rows), 2),
        "avg_r": round(sum(s["pnl_r"] for s in rows) / n, 2) if n else 0.0,
        "best": max((s["pnl_pct"] for s in rows), default=0.0),
        "worst": min((s["pnl_pct"] for s in rows), default=0.0),
        "by_reason": by_reason,
    }


def periods(closed: list[dict], now_ms: int | None = None) -> dict:
    now_ms = now_ms or int(time.time() * 1000)
    day = 86400_000
    return {"day": summarize(closed, now_ms - day), "week": summarize(closed, now_ms - 7 * day),
            "month": summarize(closed, now_ms - 30 * day), "all": summarize(closed)}
