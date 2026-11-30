"""Kanal xabarlari. Signal matni Apex formatida: kanalni o'qiydigan bot (parser.py) va Reels agenti ham tushunadi."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

DISCLAIMER = "⚠️ Moliyaviy maslahat emas. Savdo yuqori xavf bilan bog'liq."
REASONS = {"tp_all": "🎯 Barcha targetlar olindi", "sl": "🛑 Stop urildi", "sl_after_tp": "🔒 Qolgan qism foydada yopildi (stop ko'tarilgan edi)",
           "breakeven": "⚖️ Kirish narxida yopildi (TP1 dan keyin stop zararsizga o'tgan edi)", "expired": "⌛ Vaqt tugadi, bozor narxida yopildi"}


def fmt(x: float) -> str:
    if x >= 1000:
        return f"{x:.2f}"
    s = f"{x:.6g}" if x >= 1 else f"{x:.8f}".rstrip("0")
    return s.rstrip(".")


def signal_text(sig: dict) -> str:
    ticker = sig["symbol"].removesuffix("USDT")
    arrow = "🟢" if sig["side"] == "LONG" else "🔴"
    risk = abs(sig["entry"] - sig["stop"]) / sig["entry"] * 100
    return "\n".join([
        f"{arrow} ${ticker} -> {sig['side']}",
        f"Точка входа: {fmt(sig['entry'])}",
        f"Таргеты: {', '.join(fmt(t) for t in sig['targets'])}",
        f"Стоп: {fmt(sig['stop'])}",
        "",
        f"🤖 Avto-signal #{sig['id']} | {sig['tf']} | stop {risk:.2f}% | R/R 1:{sig['rr']}",
        f"Asos: {sig['reason']}",
        DISCLAIMER,
    ])


def event_text(sig: dict, ev: dict) -> str:
    ticker = sig["symbol"].removesuffix("USDT")
    if ev["type"] == "tp":
        move = abs(ev["price"] - sig["entry"]) / sig["entry"] * 100
        extra = ""
        if sig["status"] == "open":
            extra = "\nStop kirish narxiga ko'chirildi (zararsiz)." if ev["n"] == 1 and sig["sl_now"] == sig["entry"] else \
                    f"\nStop {fmt(sig['sl_now'])} ga ko'tarildi." if ev["n"] >= 2 else ""
        return f"✅ #{sig['id']} ${ticker} {sig['side']}: Target {ev['n']} ({fmt(ev['price'])}) olindi, +{move:.2f}%{extra}"
    lev = sig.get("leverage") or 1
    pnl = sig["pnl_pct"]
    lines = [f"{'💰' if pnl > 0 else '🔻' if pnl < 0 else '⚖️'} #{sig['id']} ${ticker} {sig['side']} yopildi",
             REASONS.get(sig["close_reason"], sig["close_reason"]),
             f"Kirish {fmt(sig['entry'])} → chiqish {fmt(sig['exit'])}",
             f"Natija: {pnl:+.2f}% ({sig['pnl_r']:+.2f}R)" + (f" | x{lev} bilan {pnl * lev:+.2f}%" if lev > 1 else ""),
             f"Davomiyligi: {_dur(sig['closed_at'] - sig['opened_at'])}"]
    return "\n".join(lines)


def _dur(ms: int) -> str:
    m = max(0, ms // 60000)
    return f"{m // 1440} kun {m % 1440 // 60} soat" if m >= 1440 else f"{m // 60} soat {m % 60} daqiqa" if m >= 60 else f"{m} daqiqa"


def stats_text(title: str, s: dict, open_count: int, leverage: int = 1) -> str:
    if not s["total"]:
        return f"📊 {title}\nYopilgan signal yo'q. Ochiq: {open_count}"
    lines = [f"📊 {title}",
             f"Signallar: {s['total']} | ✅ {s['wins']} | ❌ {s['losses']} | ⚖️ {s['breakeven']}",
             f"Win rate: {s['win_rate']}% | TP1 gacha yetgan: {s['tp1_rate']}%",
             f"Jami: {s['pnl_pct']:+.2f}% ({s['pnl_r']:+.2f}R), o'rtacha {s['avg_r']:+.2f}R"
             + (f" | x{leverage} bilan {s['pnl_pct'] * leverage:+.2f}%" if leverage > 1 else ""),
             f"Eng yaxshi {s['best']:+.2f}% | eng yomon {s['worst']:+.2f}%",
             f"Ochiq signallar: {open_count}",
             "Foiz: har signalga bir xil hajm, yelkasiz narx harakati."]
    return "\n".join(lines)


def local_now(tz_hours: float) -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=tz_hours)
