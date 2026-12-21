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
# egasi 2026-12-17: qat'iy stop — har signal 20x, stop marjaning 50% i (20x da narxdan 2.5%): 20$ marja → stopda −10$,
# TP3 (2R) da +20$. 0 = o'chiq (muallifning stopi ishlatiladi).
FIXED_LEV = int(os.environ.get("MANUAL_FIXED_LEVERAGE", "20"))
STOP_MARGIN = float(os.environ.get("MANUAL_STOP_MARGIN", "0.5"))
EXAMPLE_MARGIN = float(os.environ.get("MANUAL_EXAMPLE_MARGIN", "20"))   # egasi 2026-12-21: e'londagi misol — $20 marja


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
    if "таргет" in t and "стоп" in t and ("long" in t or "short" in t):   # ruscha shablon: Точка входа / Таргет / Стоп
        return True
    return ("take" in t or "tp" in t) and ("stop" in t or "sl" in t) and ("long" in t or "short" in t)


RU_HEAD = re.compile(r"^\W*\$?([A-Za-z0-9]{2,20})\s*(?:/USDT)?\s*[-–—:>]*\s*(LONG|SHORT)\b", re.I | re.M)
LEV_RE = re.compile(r"плечо\s*[xх×]?\s*(\d{1,3})|\b[xх×]\s*(\d{1,3})\b|\b(\d{1,3})\s*[xх×](?![a-zа-я])", re.I)


def _lev(line: str) -> int | None:
    m = LEV_RE.search(line or "")
    return int(next(g for g in m.groups() if g)) if m else None


def parse_ru(text: str) -> Parsed:
    """📉 WLD SHORT плечо x25 / Точка входа: рынок (0.2211) / Таргет 1..N: / Стоп: — «Моя маржа», «Банк» o'qilmaydi."""
    m = RU_HEAD.search(text)
    if not m:
        raise ManualError("juftlik va yo'nalish topilmadi (masalan: WLD SHORT)")
    base, side = m.group(1).upper(), m.group(2).upper()
    e = re.search(r"Точка\s+входа\s*:[^\d\n]*" + NUM, text, re.I)
    if not e:
        raise ManualError("«Точка входа» topilmadi")
    targets = [_f(x) for x in re.findall(r"Таргет\s*\d*\s*:\s*" + NUM, text, re.I)]
    if not targets:
        block = re.search(r"Таргеты?\s*:\s*([\d.,\s]+)", text, re.I)
        targets = [_f(x) for x in re.findall(NUM, block.group(1))] if block else []
    if not targets:
        raise ManualError("«Таргет» narxlari topilmadi")
    st = re.search(r"Стоп\s*:\s*" + NUM, text, re.I)
    if not st:
        raise ManualError("«Стоп» topilmadi")
    head_line = text[m.start():].splitlines()[0]
    return Parsed(base if base.endswith("USDT") else base + "USDT", side, _f(e.group(1)), targets, _f(st.group(1)), _lev(head_line))


# ---- rasmli qisqa shablon: «Открыла шорт: 20х 80$ / Стоп: 41.30» + birja skrinshoti (juftlik va narx rasmda)
OPEN_RE = re.compile(r"откры(?:л|ла|ли|ваю)?\s+(шорт|лонг|short|long)\b", re.I)
TICKER_RE = re.compile(r"\b([A-Z0-9]{2,15})[-/ ]?USDT\b")
LEAD_NUM_RE = re.compile(r"^\s*\$?(\d{1,7}(?:\s?[.,]\s?\d[\d ]{0,12})?)(?!\d)")  # «0. 1 1941 Макс…» → 0.11941
USD_RE = re.compile(r"\$\s?(\d{1,7}[.,]\d{1,8})")
MARK_RE = re.compile(r"(?:маркиров|mapkupo|mark)\w*\W{0,3}(\d{1,7}[.,]\d{1,8})", re.I)
# egasi 2026-12-17: TP lar katta edi — 3 ta TP, oxirgisi foyda:zarar 1:2 (1R / 1.5R / 2R), yopish ulushi 50/30/20 (engine.default_split)
TP_R = tuple(float(x) for x in os.environ.get("MANUAL_TP_R", "1,1.5,2").split(",") if x.strip())  # TP = stop masofasining 1, 1.5, 2 barobari
FIT_TP = os.environ.get("MANUAL_FIT_TP", "1") != "0"   # TP lar aynan TP_R ga qo'yiladi (muallifning uzoq TP lari qisqartiriladi)


def looks_like_open(text: str) -> bool:
    return bool(OPEN_RE.search(text or "")) and "стоп" in (text or "").lower()


def _close(a: float, b: float, tol: float = 0.02) -> bool:
    return a > 0 and b > 0 and abs(a - b) / b <= tol


def _ocr_price(lines: list[str]) -> float | None:
    """Oxirgi narx: juftlikdan keyingi birinchi raqamli qator boshi (OCR bo'lib yuborgan raqamlar birlashtiriladi).
    U «$…» narx yoki markirovka narxiga yaqin bo'lsa olinadi; aks holda o'sha ikkisidan biri."""
    text = "\n".join(lines)
    refs = [_f(m.group(1)) for r in (USD_RE, MARK_RE) for m in r.finditer(text)]
    lead = None
    for ln in lines:
        if ln.strip().startswith("$"):
            continue
        mm = LEAD_NUM_RE.match(ln)
        if mm and re.search(r"\d", mm.group(1)):
            try:
                lead = _f(re.sub(r"\s", "", mm.group(1)))
            except ValueError:
                lead = None
            break
    if lead and (not refs or any(_close(lead, r) for r in refs)):
        return lead
    for r in refs:  # $ narx va markirovka bir-biriga mos bo'lsa
        if any(_close(r, o) for o in refs if o is not r) or len(refs) == 1:
            return r
    return None


def parse_open(caption: str, ocr_text: str) -> Parsed:
    """Rasmli signal: yo'nalish, yelka, stop — matndan; juftlik va narx — skrinshot OCR matnidan; TP — formula (TP_R)."""
    m = OPEN_RE.search(caption or "")
    if not m:
        raise ManualError("«Открыла шорт/лонг» topilmadi")
    side = "SHORT" if m.group(1).lower() in ("шорт", "short") else "LONG"
    st = re.search(r"Стоп\s*:?\s*" + NUM, caption, re.I)
    if not st:
        raise ManualError("«Стоп» topilmadi")
    rest = caption[m.end():]
    lines = (ocr_text or "").splitlines()
    ti = next((i for i, ln in enumerate(lines) if TICKER_RE.search(ln)), None)
    if ti is None:
        raise ManualError("rasmda juftlik (…USDT) o'qilmadi")
    base = TICKER_RE.search(lines[ti]).group(1)
    price = _ocr_price(lines[ti + 1:])
    if price is None:
        raise ManualError("rasmda narx o'qilmadi")
    stop = _f(st.group(1))
    if (side == "SHORT" and stop <= price) or (side == "LONG" and stop >= price):
        raise ManualError(f"{side}: stop narxning noto'g'ri tomonida (rasm noto'g'ri o'qilgan bo'lishi mumkin)")
    risk = abs(stop - price)
    if not 0.2 <= risk / price * 100 <= 30:
        raise ManualError(f"stop masofasi g'ayrioddiy ({risk / price * 100:.2f}%) — rasm noto'g'ri o'qilgan bo'lishi mumkin")
    sgn = -1 if side == "SHORT" else 1
    targets = [float(f"{price + sgn * k * risk:.8g}") for k in TP_R]
    if any(t <= 0 for t in targets):
        raise ManualError("TP 0 dan past chiqdi")
    return Parsed(base + "USDT", side, price, targets, stop, _lev(rest.splitlines()[0] if rest else ""))


def parse(text: str) -> Parsed:
    if re.search(r"Точка\s+входа", text, re.I):
        return parse_ru(text)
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
    fixed = FIXED_LEV > 0 and STOP_MARGIN > 0
    if fixed:
        lev_fixed = min(FIXED_LEV, cap)
        new_stop = rnd(price - sgn * price * STOP_MARGIN / lev_fixed)
        if new_stop != stop:
            fixes.append(f"stop {stop:g} → {new_stop:g} ({lev_fixed}x da marjaning {STOP_MARGIN * 100:g}% i)")
            stop = new_stop
    if FIT_TP and TP_R:
        # TP lar hozirgi narx va stop masofasiga moslanadi: k-TP aynan k·R (TP_R) uzoqlikda (egasi 2026-12-17:
        # muallifning uzoq TP lari ham qisqartiriladi, oxirgi TP — foyda:zarar 1:2).
        risk = abs(price - stop)
        new_tg = [rnd(price + sgn * k * risk) for k in TP_R]
        if new_tg != tg:
            fixes.append("TP lar stopga moslandi (foyda:zarar " + ", ".join(f"1:{k:g}" for k in TP_R) + ")")
            tg = new_tg
    if sgn * (price - tg[0]) >= 0:
        raise ManualError(f"narx ({price:g}) allaqachon TP1 dan o'tgan — signal eskirgan")
    drift = sgn * (price - p.entry) / p.entry * 100
    if drift > MAX_DRIFT:
        warns.append(f"narx kirishdan {drift:.2f}% {'yuqori' if p.side == 'LONG' else 'past'} — foyda/zarar nisbati yomonlashgan")
    stop_frac = abs(price - stop) / price
    if fixed:
        lev = lev_fixed
        if p.leverage and p.leverage != lev:
            fixes.append(f"yelka {p.leverage}x → {lev}x")
    elif RISK_PCT > 0:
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


def _margin_lines(pl: Plan) -> list[str]:
    """Misol: EXAMPLE_MARGIN $ marja bilan stopdagi zarar va har TP dagi foyda (to'liq hajm uchun)."""
    notional = EXAMPLE_MARGIN * pl.leverage
    loss = notional * pl.stop_pct / 100
    gains = [notional * abs(t - pl.price) / pl.price for t in pl.targets]
    return [f"   ${EXAMPLE_MARGIN:g} marja · {pl.leverage}x: pozitsiya ${notional:.2f}",
            f"   stopda: −${loss:.2f} · TP larda: " + " / ".join(f"+${g:.2f}" for g in gains)]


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
             *(_margin_lines(pl) if EXAMPLE_MARGIN > 0 and risk_pct <= 0 else
               [f"   $100 balansda: marja ${ex['margin']:.2f}, pozitsiya ${ex['notional']:.2f}",
                f"   stopda: −${ex['loss']:.2f} · TP larda: " + " / ".join(f"+${g:.2f}" for g in ex["gains"])]),
             f"🤖 Faol botlar: {bots} ta"]
    if pl.fixes:
        lines += ["", "🔧 Tuzatildi: " + "; ".join(pl.fixes)]
    if pl.warnings:
        lines += ["⚠️ " + "; ".join(pl.warnings)]
    lines += ["", "E'lon qilib, savdoga kiraymi?"]
    return "\n".join(lines)
