"""Admin (signal muallifi) Telegram'da yuborgan signalni o'qish, tekshirish va tuzatish.

Format (egasining xabari):
    🟢 $FIGHT -> LONG
    ❇️Kirish nuqtasi : 0.0215525
    ✅Take Profit:
    0.022506
    0.023459
    0.024412
    🛑Stop Loss: 0.020599

Tuzatishlar: juftlik nomi (FIGHT → FIGHTUSDT), TP tartibi va takrorlari, narxlarni birja qadamiga yaxlitlash,
yelkani stop masofasiga moslash (stopda marjaning ko'pi bilan SAFE_LOSS qismi yo'qoladi — likvidatsiyadan oldin
stop ishlaydi), haqiqiy kirish — bozor narxi. Noto'g'ri signal (stop/TP teskari tomonda, narx TP1 dan o'tgan)
e'lon qilinmaydi.
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass, field

NUM = r"(\d+(?:[.,]\d+)?)"
SAFE_LOSS = float(os.environ.get("MANUAL_SAFE_LOSS", "0.5"))       # stopda marjaning ko'pi bilan 50% i
RISK_PCT = float(os.environ.get("MANUAL_RISK_PCT", "0"))           # 0 = eski usul (balans % i marja); >0 = tavakkal %
SIZE_PCT = float(os.environ.get("MANUAL_SIZE_PCT", "10"))          # eski usul: har savdoga balansning 10% i marja
LIQ_LIMIT = 0.89                                                    # stopda marjaning 89% idan ko'pi yo'qolsa — likvidatsiya xavfi
MAX_DRIFT = float(os.environ.get("MANUAL_MAX_DRIFT_PCT", "1.0"))   # kirishdan shuncha % uzoqlashsa — ogohlantirish


class ManualError(ValueError):
    pass


@dataclass
class Parsed:
    symbol: str
    side: str
    entry: float
    targets: list[float]
    stop: float
    leverage: int | None = None


@dataclass
class Plan:
    symbol: str
    side: str
    price: float            # haqiqiy kirish (bozor narxi)
    entry: float            # muallif yozgan kirish
    targets: list[float]
    stop: float
    leverage: int
    stop_pct: float         # kirishdan stopgacha, %
    fixes: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _f(x: str) -> float:
    return float(x.replace(",", "."))


def looks_like_signal(text: str) -> bool:
    t = text.lower()
    return ("take" in t or "tp" in t) and ("stop" in t or "sl" in t) and ("long" in t or "short" in t)


def parse(text: str) -> Parsed:
    t = text.replace(" ", " ")
    m = re.search(r"\$?\s*([A-Za-z0-9]{2,20})\s*(?:/USDT)?\s*[-–—=]*>?\s*(LONG|SHORT)", t, re.I)
    if not m:
        raise ManualError("juftlik va yo'nalish topilmadi (masalan: $FIGHT -> LONG)")
    base, side = m.group(1).upper(), m.group(2).upper()
    symbol = base if base.endswith("USDT") else base + "USDT"
    e = re.search(r"kirish[^0-9]*" + NUM, t, re.I) or re.search(r"entry[^0-9]*" + NUM, t, re.I)
    if not e:
        raise ManualError("kirish nuqtasi topilmadi")
    s = re.search(r"(?:stop\s*loss|stop|sl)[^0-9]*" + NUM, t, re.I)
    if not s:
        raise ManualError("Stop Loss topilmadi")
    tp_block = re.search(r"take\s*profit[^0-9]*(.*?)(?:🛑|stop|sl\b|$)", t, re.I | re.S)
    if not tp_block:
        raise ManualError("Take Profit topilmadi")
    targets = [_f(x) for x in re.findall(NUM, tp_block.group(1))]
    targets = [x for x in targets if x > 0]
    if not targets:
        raise ManualError("Take Profit narxlari topilmadi")
    lev = re.search(r"(\d{1,3})\s*x\b", t, re.I)
    return Parsed(symbol, side, _f(e.group(1)), targets, _f(s.group(1)), int(lev.group(1)) if lev else None)


def safe_leverage(stop_frac: float, cap: int) -> int:
    """Stopda marjaning SAFE_LOSS qismidan ko'pi yo'qolmaydigan eng katta yelka (1..cap)."""
    if stop_frac <= 0:
        return 1
    return max(1, min(cap, int(SAFE_LOSS / stop_frac)))


def plan(p: Parsed, price: float, tick: float | None, cap: int) -> Plan:
    rnd = (lambda x: round(round(x / tick) * tick, 12)) if tick else (lambda x: float(f"{x:.8g}"))
    fixes, warns = [], []
    sgn = 1 if p.side == "LONG" else -1
    tg = sorted({rnd(x) for x in p.targets}, reverse=(p.side == "SHORT"))
    if len(tg) != len(p.targets):
        fixes.append("takroriy TP olib tashlandi")
    if tg != p.targets[: len(tg)]:
        fixes.append("TP lar tartiblandi")
    stop = rnd(p.stop)
    if sgn * (p.entry - stop) <= 0:
        raise ManualError(f"{p.side}: stop kirishning {'ostida' if p.side == 'LONG' else 'ustida'} bo'lishi kerak")
    if any(sgn * (x - p.entry) <= 0 for x in tg):
        raise ManualError(f"{p.side}: TP lar kirishning {'ustida' if p.side == 'LONG' else 'ostida'} bo'lishi kerak")
    if sgn * (price - stop) <= 0:
        raise ManualError(f"narx ({price:g}) allaqachon stopdan o'tgan — signal eskirgan")
    if sgn * (price - tg[0]) >= 0:
        raise ManualError(f"narx ({price:g}) allaqachon TP1 dan o'tgan — signal eskirgan")
    drift = sgn * (price - p.entry) / p.entry * 100
    if drift > MAX_DRIFT:
        warns.append(f"narx kirishdan {drift:.2f}% {'yuqori' if p.side == 'LONG' else 'past'} — foyda/zarar nisbati yomonlashgan")
    stop_frac = abs(price - stop) / price
    if RISK_PCT > 0:
        lev = safe_leverage(stop_frac, cap)
        if p.leverage and p.leverage < lev:
            lev = p.leverage
        elif p.leverage and p.leverage > lev:
            fixes.append(f"yelka {p.leverage}x → {lev}x (stop likvidatsiyadan oldin ishlashi uchun)")
    else:   # eski usul: yozilgan yelka yoki 20x; faqat stop likvidatsiyadan keyin bo'lsa kamaytiriladi
        want = min(p.leverage or cap, cap)
        lev = want if stop_frac * want < LIQ_LIMIT else max(1, int(LIQ_LIMIT / stop_frac))
        if lev != want:
            fixes.append(f"yelka {want}x → {lev}x (aks holda stopdan oldin likvidatsiya bo'lardi)")
    return Plan(p.symbol, p.side, price, p.entry, tg, stop, lev, round(stop_frac * 100, 2), fixes, warns)


def sizing_example(pl: Plan, balance: float = 100.0, risk_pct: float = RISK_PCT) -> dict:
    """$balance balansda: marja, pozitsiya hajmi, stopdagi zarar va har TP dagi foyda (to'liq hajm uchun)."""
    stop_frac = pl.stop_pct / 100
    if risk_pct > 0:
        notional = min(balance * risk_pct / 100 / stop_frac, balance * 0.25 * pl.leverage)
    else:
        notional = balance * SIZE_PCT / 100 * pl.leverage
    margin = notional / pl.leverage
    loss = notional * stop_frac
    gains = [notional * abs(t - pl.price) / pl.price for t in pl.targets]
    return {"balance": balance, "margin": margin, "notional": notional, "loss": loss, "gains": gains}


def preview_text(pl: Plan, bots: int, risk_pct: float = RISK_PCT) -> str:
    ex = sizing_example(pl, 100.0, risk_pct)
    icon = "🟢" if pl.side == "LONG" else "🔴"
    lines = [f"{icon} {pl.symbol} → {pl.side} · {pl.leverage}x isolated",
             f"❇️ Siz yozgan kirish: {pl.entry:g} · hozirgi narx: {pl.price:g}",
             "✅ TP: " + " · ".join(f"{x:g}" for x in pl.targets),
             f"🛑 SL: {pl.stop:g} (kirishdan {pl.stop_pct}%)",
             "",
             (f"💰 Hajm: har savdoda balansning {risk_pct:g}% i xavf ostida." if risk_pct > 0
              else f"💰 Hajm: har savdoga balansning {SIZE_PCT:g}% i marja · {pl.leverage}x"),
             f"   $100 balansda: marja ${ex['margin']:.2f}, pozitsiya ${ex['notional']:.2f}",
             f"   stopda: −${ex['loss']:.2f} · TP larda: " + " / ".join(f"+${g:.2f}" for g in ex["gains"]),
             f"🤖 Faol botlar: {bots} ta"]
    if pl.fixes:
        lines += ["", "🔧 Tuzatildi: " + "; ".join(pl.fixes)]
    if pl.warnings:
        lines += ["⚠️ " + "; ".join(pl.warnings)]
    lines += ["", "E'lon qilib, savdoga kiraymi?"]
    return "\n".join(lines)
