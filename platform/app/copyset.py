"""Nusxa sozlamalari: tekshirish, saqlash va yangi savdodan oldingi qoidalar.

Foydalanuvchi ustani tugatib saqlamaguncha (`Bot.copy_set` bo'sh) dvigatel avvalgidek ishlaydi. Saqlangandan keyin
hajm, yelka, marja turi, juftliklar, manba va kunlik zarar limiti aynan foydalanuvchi tanlagandek qo'llanadi.
"""
from __future__ import annotations

import re

SOURCES = ("manual", "auto")
MODES = ("pct", "fixed")
MARGINS = ("ISOLATED", "CROSSED")
SYMBOL_MODES = ("all", "only", "except")
MAX_SYMBOLS = 40
MAX_PCT = 25                   # bitta savdoga bo'sh balansning eng ko'p ulushi (foizda ham, aniq summada ham)
AUTO_PREFIX = "🤖"


class CopyError(ValueError):
    pass


def source_of(note: str) -> str:
    return "auto" if (note or "").startswith(AUTO_PREFIX) else "manual"


def base(symbol: str) -> str:
    """Tanga nomi: 1000PEPEUSDT, 1MBABYDOGEUSDT va PEPE bitta tanga hisoblanadi."""
    b = symbol.upper().removesuffix("USDT")
    return re.sub(r"^(1000+|1M)(?=[A-Z])", "", b) or b


def defaults(bot) -> dict:
    """Hozirgi (usta tugatilmagan) holat — ustaning boshlang'ich qiymatlari."""
    return {"mode": "pct", "sizePct": bot.size_pct, "fixedUsdt": 20.0, "leverage": bot.leverage, "margin": "ISOLATED",
            "maxPositions": bot.max_positions, "dailyLossPct": bot.max_daily_loss_pct, "slipPct": 0.0, "maxExposure": 0.0,
            "breakeven": bot.breakeven_after_tp1, "sources": list(SOURCES), "symbolMode": "all", "symbols": []}


def current(bot) -> dict:
    return {**defaults(bot), **(bot.copy_set or {})}


def _num(b: dict, key: str, lo: float, hi: float, label: str, whole: bool = False) -> float:
    try:
        if isinstance(b[key], bool):
            raise TypeError
        v = float(b[key])
    except (KeyError, TypeError, ValueError, OverflowError):
        raise CopyError(f"{label}: qiymat kiritilmagan") from None
    if not lo <= v <= hi:                      # NaN ham shu yerda rad etiladi
        raise CopyError(f"{label}: {lo:g} dan {hi:g} gacha bo'lishi kerak")
    return int(v) if whole else round(v, 2)


def _one(b: dict, key: str, allowed: tuple, label: str) -> str:
    if b.get(key) not in allowed:
        raise CopyError(f"{label}: noto'g'ri qiymat")
    return b[key]


def clean(b: dict, max_leverage: int) -> dict:
    """Ustadan kelgan to'liq to'plam. Noto'g'ri qiymat jim tuzatilmaydi — xato qaytadi."""
    if not isinstance(b, dict):
        raise CopyError("Sozlamalar noto'g'ri")
    out = {
        "mode": _one(b, "mode", MODES, "Hajm turi"),
        "sizePct": _num(b, "sizePct", 1, MAX_PCT, "Balans foizi"),
        "fixedUsdt": _num(b, "fixedUsdt", 5, 10_000, "Savdo summasi"),
        "leverage": _num(b, "leverage", 1, max_leverage, "Yelka", whole=True),
        "margin": _one(b, "margin", MARGINS, "Marja turi"),
        "maxPositions": _num(b, "maxPositions", 1, 10, "Pozitsiyalar soni", whole=True),
        "dailyLossPct": _num(b, "dailyLossPct", 1, 50, "Kunlik zarar limiti"),
        "slipPct": _num(b, "slipPct", 0, 5, "Narx farqi"),
        "maxExposure": _num({"maxExposure": b.get("maxExposure", 0)}, "maxExposure", 0, 50, "Umumiy hajm limiti"),
        "breakeven": _one({"breakeven": b.get("breakeven", True)}, "breakeven", (True, False), "Zararsizga o'tkazish") is True,
        "symbolMode": _one(b, "symbolMode", SYMBOL_MODES, "Juftliklar"),
    }
    src = b.get("sources")
    if not isinstance(src, list) or not src or any(x not in SOURCES for x in src):
        raise CopyError("Kamida bitta strategiya tanlang")
    out["sources"] = [x for x in SOURCES if x in src]
    syms = b.get("symbols") or []
    if not isinstance(syms, list) or len(syms) > MAX_SYMBOLS:
        raise CopyError(f"Juftliklar ko'pi bilan {MAX_SYMBOLS} ta")
    names = []
    for x in syms:
        name = "".join(ch for ch in str(x).upper() if ch.isascii() and ch.isalnum())[:20]
        if name:
            names.append(name if name.endswith("USDT") else name + "USDT")
    out["symbols"] = sorted(set(names))
    if out["symbolMode"] == "only" and not out["symbols"]:
        raise CopyError("«Faqat tanlanganlar» uchun kamida bitta juftlik qo'shing")
    return out


def apply(bot, c: dict) -> None:
    """Bot ustunlari ham yangilanadi: eski ekran va veb-sahifa bir xil raqamni ko'rsatadi."""
    bot.copy_set = c
    bot.size_pct, bot.leverage, bot.max_positions = c["sizePct"], c["leverage"], c["maxPositions"]
    bot.max_daily_loss_pct, bot.breakeven_after_tp1 = c["dailyLossPct"], c["breakeven"]


def skip_reason(c: dict | None, sig, price: float) -> str:
    """Signal shu foydalanuvchiga nusxalanmasa — sababi (bo'sh = nusxalanadi)."""
    if not c:
        return ""
    if source_of(sig.note) not in c["sources"]:
        return "bu strategiya tanlanmagan"
    listed = base(sig.symbol) in {base(x) for x in c["symbols"]}
    if c["symbolMode"] == "only" and not listed:
        return f"{sig.symbol} tanlangan juftliklar ro'yxatida yo'q"
    if c["symbolMode"] == "except" and listed:
        return f"{sig.symbol} istisno qilingan"
    return late_reason(c, sig, price)


def late_reason(c: dict, sig, price: float) -> str:
    """Narx signal kirishidan foydalanuvchi limitidan ko'p uzoqlashganmi (yomon tomonga)."""
    if c["slipPct"] and sig.entry:
        worse = (price - sig.entry) / sig.entry * 100 * (1 if sig.side == "LONG" else -1)
        if worse > c["slipPct"]:
            return f"narx kirishdan {worse:.2f}% uzoqlashgan (limit {c['slipPct']:g}%)"
    return ""
