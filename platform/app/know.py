"""Apex AI biladigan bozor (egasi 2026-12-26: «1 oy oldingi ma'lumotlarni ham to'liq bilsin»).

Narx birinchi savdo kunidan bugungacha, istalgan sana va soatda; umumiy bozor istalgan davrda; so'nggi yangiliklar.
Har javob ikki qism: `card` — ekrandagi karta, `say` — AI'ga beriladigan raqamlar. Ovozli va yozma AI uchun manba bitta (`run`).
Shamlar: Binance spot (eng uzun tarix) → Binance Futures → CoinGecko (Binance'da yo'q tangalar, bir yilgacha).
Javob keshdan darhol beriladi, eskirgani orqa fonda yangilanadi: AI kutib qolmasin. Bu savdo maslahati emas.
"""
from __future__ import annotations

import calendar
import email.utils
import html
import logging
import os
import re
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from . import coins_market as CM
from . import main as M
from .market import STABLE
from .netguard import client_ip, take

log = logging.getLogger("apex.know")
router = APIRouter(prefix="/api/know")

SPOT, FUTURES = "https://data-api.binance.vision/api/v3/klines", "https://fapi.binance.com/fapi/v1/klines"
MIN, HOUR, DAY = 60_000, 3_600_000, 86_400_000
# Davr: necha kun, sham oralig'i, nechta sham, kesh (soniya). Kunlik va haftaliklar umumiy qatordan qirqiladi.
SPANS = {"day": (1, "15m", 97, 60), "week": (7, "1h", 169, 300), "month": (30, "4h", 181, 600), "quarter": (91, "1d", 0, 0),
         "half": (182, "1d", 0, 0), "year": (365, "1d", 0, 0), "all": (0, "1w", 0, 0)}
SPAN_NAME = {"day": "last 24 hours", "week": "last 7 days", "month": "last 30 days", "quarter": "last 3 months", "half": "last 6 months",
             "year": "last 12 months", "all": "since trading began"}
MARKET_KEY = {"day": "ch24", "week": "ch7", "month": "ch30", "year": "ch1y"}
BACK = (("7 days ago", 7), ("30 days ago", 30), ("90 days ago", 90), ("180 days ago", 180), ("1 year ago", 365), ("2 years ago", 730))
POINTS = 48
WARM = ("BTC", "ETH", "SOL", "BNB", "XRP", "TON", "DOGE", "ADA", "TRX", "SUI")
WARM_EVERY = 240
LIMIT = (90, 60)               # bir manzildan daqiqasiga shuncha so'rov
KEYS = 240                     # keshdagi eng ko'p yozuv
NONE_FOR = 20                  # topilmagan tanga shuncha soniya qayta qidirilmaydi
SYM = re.compile(r"[^A-Z0-9]")



def fn(name: str, text: str, props: dict | None = None, need: tuple[str, ...] = ()) -> dict:
    d = {"name": name, "description": text}
    if props:
        d["parameters"] = {"type": "OBJECT", "properties": props, "required": list(need)}
    return d


# AI uchun vositalar e'loni: ovozli (app/voice.py) va yozma (app/assistant.py) yordamchida bitta.
DECLS = [
    fn("price", "Bitta tanganing narxi: hozirgi narxi va birinchi savdo kunidan bugungacha istalgan davr, sana yoki soatdagi narxi, o'zgarishi, "
                "eng yuqori va eng past nuqtasi, RSI va o'rtachalari. Tanga yoki uning narxi haqidagi har savolda chaqir.",
       {"coin": {"type": "STRING", "description": "Tanga belgisi: BTC, ETH, SOL…"},
        "period": {"type": "STRING", "enum": list(SPANS), "description": "So'ralgan davr: day — 24 soat, week, month, quarter — 3 oy, half — 6 oy, year, all — butun tarix. «Bir oy oldin», «o'tgan yili» deyilsa ham albatta ber (month, year): ekrandagi grafik shu davrni ko'rsatadi. Vaqt aytilmagan bo'lsa day."},
        "date": {"type": "STRING", "description": "Faqat aniq kun, oy yoki yildagi narx so'ralsa: 2026-11-26, 2026-11 yoki 2021. «Kecha», «o'tgan dushanba» kabi so'zni bugungi sanadan hisobla."},
        "time": {"type": "STRING", "description": "Shu kunning aniq soati so'ralsa, foydalanuvchi vaqti bilan: 09:00. Bunda date ham beriladi."}}, ("coin",)),
    fn("market", "Umumiy bozor holati tanlangan davrda: nechta tanga o'sdi va tushdi, yetakchilar, eng ko'p tushganlar, bozor qiymati, Bitkoin ulushi, qo'rquv va ochko'zlik indeksi.",
       {"period": {"type": "STRING", "enum": list(MARKET_KEY), "description": "day — 24 soat, week, month yoki year"}}),
    fn("news", "Kripto dunyosidagi so'nggi yangiliklar sarlavhalari. Yangilik so'ralsa yoki bozor nega ko'tarilgani yoki tushgani so'ralsa chaqir.",
       {"coin": {"type": "STRING", "description": "Faqat shu tanga haqida kerak bo'lsa"}}),
]

_cache: dict[str, tuple[float, object]] = {}
_lock = threading.Lock()
_busy: set[str] = set()
_where: dict[str, int] = {}    # tanga → qaysi bozorda topilgan
_pool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="know")


def swr(key: str, ttl: float, fetch, stale: float):
    """Yangi bo'lsa — keshdan; `stale` gacha eskirgan bo'lsa ham darhol, yangisi orqa fonda olinadi; bo'lmasa — kutib olinadi."""
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1]
        later = bool(hit) and now - hit[0] < ttl + stale
        if later and key in _busy:
            return hit[1]
        if later:
            _busy.add(key)

    def load():
        try:
            val = fetch()
            with _lock:
                if len(_cache) > KEYS:
                    for k in sorted(_cache, key=lambda k: _cache[k][0])[:KEYS // 3]:
                        del _cache[k]
                if val:
                    _cache[key] = (time.time(), val)
                elif not hit:                          # topilmadi: bir zum qayta so'ralmaydi
                    _cache[key] = (time.time() - max(0.0, ttl - NONE_FOR), val)
            return val
        finally:
            with _lock:
                _busy.discard(key)

    if later:
        _pool.submit(_quiet, load)
        return hit[1]
    try:
        return load() or (hit[1] if hit else None)
    except Exception:
        if hit:
            return hit[1]
        raise


def _quiet(f):
    try:
        return f()
    except Exception as e:
        log.info("know: %s", type(e).__name__)
        return None


# ---------------------------------------------------------------- shamlar
def _klines(base: str, iv: str, limit: int, start: int | None = None) -> list[list[float]]:
    """[[ms, ochilish, yuqori, past, yopilish], …] eskidan yangiga. Tanga qaysi bozorda borligi eslab qolinadi."""
    plan = [(SPOT, f"{base}USDT", 1), (FUTURES, f"{base}USDT", 1), (FUTURES, f"1000{base}USDT", 1000)]
    order = sorted(range(3), key=lambda i: (i != _where.get(base, 0), i))
    for i in order:
        url, sym, div = plan[i]
        try:
            rows = CM._get(f"{url}?symbol={sym}&interval={iv}&limit={limit}" + (f"&startTime={start}" if start else ""), timeout=5.0)
        except Exception:
            continue
        if isinstance(rows, list) and rows:
            _where[base] = i
            return [[int(r[0]), *(float(x) / div for x in r[1:5])] for r in rows]
    return []


def _listed(base: str) -> dict:
    """CoinGecko ro'yxatidagi yozuv: nomi, logotipi, kapitali."""
    return next((c for c in _soon(CM.top100) or [] if (c.get("sym") or "").upper() == base), {})


def symbol(raw: object) -> str:
    """«btcusdt», «1000PEPE», «Solana» → BTC, PEPE, SOL."""
    base = re.sub(r"(?<=.)(USDT|USD|PERP)$", "", SYM.sub("", str(raw or "").upper()))
    base = re.sub(r"^1000+(?=[A-Z])", "", base)[:20]
    if len(base) < 4:
        return base
    try:
        rows = [((c.get("sym") or "").upper(), SYM.sub("", (c.get("name") or "").upper())) for c in _soon(CM.top100) or []]
    except Exception:
        return base
    return base if any(s == base for s, _ in rows) else next((s for s, n in rows if n == base), base)


def _soon(f, wait: float = 1.2):
    """Qo'shimcha ma'lumot: tez kelsa olinadi, kechiksa usiz davom etiladi (keyingi savolgacha keshga tushadi)."""
    try:
        return _pool.submit(_quiet, f).result(timeout=wait)
    except Exception:
        return None


def _gecko(base: str, days: int) -> list[list[float]]:
    """Binance'da yo'q tanga: CoinGecko narxlari sham ko'rinishida."""
    try:
        coin = _listed(base).get("id")
        if not coin:
            found = CM._get(f"{CM.CG}/search?query={base}").get("coins") or []
            same = sorted((c for c in found if (c.get("symbol") or "").upper() == base), key=lambda c: c.get("market_cap_rank") or 10 ** 9)
            coin = same[0].get("id") if same else None
        if not coin or not CM.ID_RE.match(coin):
            return []
        return [[int(t), p, p, p, p] for t, p in CM.chart(coin, max(1, min(365, days)))]
    except Exception as e:
        log.info("know gecko %s: %s", base, type(e).__name__)
        return []


def daily(base: str) -> list[list[float]]:
    return swr(f"d:{base}", 600, lambda: _klines(base, "1d", 1000) or _gecko(base, 365), 3600) or []


def weekly(base: str) -> list[list[float]]:
    return swr(f"w:{base}", 3600, lambda: _klines(base, "1w", 1000), 6 * 3600) or []


def series(base: str, span: str, now: int) -> list[list[float]]:
    days, iv, n, ttl = SPANS[span]
    if span == "all":
        return weekly(base) or daily(base)
    if iv == "1d":
        return [r for r in daily(base) if r[0] >= now - (days + 1) * DAY]
    return swr(f"{iv}:{base}", ttl, lambda: _klines(base, iv, n) or _gecko(base, days), ttl * 4) or []


def live(base: str) -> float:
    """Hozirgi narx (4 soniyalik umumiy kesh)."""
    try:
        p = M.all_prices()
        return p.get(f"{base}USDT") or (p.get(f"1000{base}USDT") or 0) / 1000
    except Exception:
        return 0.0


def price_at(rows: list[list[float]], t: int) -> float | None:
    """Kunlik qatordan o'sha paytdagi narx: kun ichida ochilishdan yopilishgacha tekis yurgan deb olinadi."""
    for i in range(len(rows) - 1, -1, -1):
        if rows[i][0] <= t:
            size = (rows[i + 1][0] - rows[i][0]) if i + 1 < len(rows) else DAY
            if t - rows[i][0] > size * 1.5:
                return None
            k = min(1.0, (t - rows[i][0]) / size)
            return rows[i][1] + (rows[i][4] - rows[i][1]) * k
    return None


# ---------------------------------------------------------------- o'qiladigan raqam va sanalar
def num(p: float | None) -> float | None:
    if p is None:
        return None
    a = abs(p)
    return round(p, 0 if a >= 10_000 else 1 if a >= 1000 else 2 if a >= 10 else 4 if a >= 0.1 else 8) if a >= 0.001 else float(f"{p:.4g}")


def pct(now: float, then: float | None) -> float | None:
    return round((now / then - 1) * 100, 2) if then else None


def stamp(ms: int, tz: int, unit: str = "day") -> str:
    f = {"minute": "%Y-%m-%d %H:%M", "day": "%Y-%m-%d", "month": "%Y-%m", "year": "%Y"}[unit]
    return time.strftime(f, time.gmtime(ms / 1000 + tz * 60))


def when(date: str, hour: str, tz: int) -> tuple[int, int, str] | None:
    """«2026-11-26», «2024-03», «2021» va «09:00» → [boshi, oxiri) ms va aniqligi. Vaqt foydalanuvchining soati bilan."""
    m = re.fullmatch(r"(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:[T ](\d{1,2}:\d{2}).*)?", date.strip())
    if not m:
        return None
    y, mo, d = int(m[1]), int(m[2] or 0), int(m[3] or 0)
    if not 2009 <= y <= 2100 or mo > 12 or (mo and d > calendar.monthrange(y, mo)[1]):
        return None
    ms = lambda y, mo, d: calendar.timegm((y, mo, d, 0, 0, 0)) * 1000 - tz * MIN  # noqa: E731
    if not mo:
        return ms(y, 1, 1), ms(y + 1, 1, 1), "year"
    if not d:
        return ms(y, mo, 1), ms(y + mo // 12, mo % 12 + 1, 1), "month"
    a = ms(y, mo, d)
    t = re.fullmatch(r"(\d{1,2}):(\d{2})", (hour or m[4] or "").strip())
    if t and int(t[1]) < 24 and int(t[2]) < 60:
        a += int(t[1]) * HOUR + int(t[2]) * MIN
        return a, a + MIN, "minute"
    return a, a + DAY, "day"


def window(base: str, a: int, b: int, unit: str, now: int) -> list[list[float]]:
    """So'ralgan vaqt oralig'ining shamlari (kun — foydalanuvchining kuni, soat — aynan o'sha daqiqa)."""
    iv, n, far = {"minute": ("1m", 1, 15 * MIN), "day": ("1h", 24, HOUR), "month": ("1d", 32, DAY), "year": ("1d", 367, DAY)}[unit]
    key = f"at:{base}:{iv}:{a}"
    rows = swr(key, 60 if b > now else 86_400, lambda: _klines(base, iv, n, a), 0) or []
    rows = [r for r in rows if r[0] < max(b, a + far)]
    if rows:
        return rows
    d = daily(base)                                    # Binance'da yo'q tanga: kunlik narxlar
    if unit == "minute":
        p = price_at(d, a)
        return [[a, p, p, p, p]] if p else []
    return [r for r in d if a - DAY // 2 <= r[0] < b]


def tech(rows: list[list[float]]) -> dict:
    """Kunlik grafikdan hisoblangan ko'rsatkichlar: 14 kunlik RSI, 50 va 200 kunlik o'rtacha."""
    c = [r[4] for r in rows]
    out = {}
    if len(c) > 30:
        up = down = 0.0
        for i in range(1, 15):
            up, down = up + max(0.0, c[i] - c[i - 1]) / 14, down + max(0.0, c[i - 1] - c[i]) / 14
        for i in range(15, len(c)):
            up, down = (up * 13 + max(0.0, c[i] - c[i - 1])) / 14, (down * 13 + max(0.0, c[i - 1] - c[i])) / 14
        out["rsi_14_days"] = round(100 - 100 / (1 + up / down), 1) if down else 100.0
    for n in (50, 200):
        if len(c) >= n:
            out[f"average_{n}_days_usd"] = num(sum(c[-n:]) / n)
    return out


# ---------------------------------------------------------------- tanga
def coin(sym: str, period: str = "", date: str = "", hour: str = "", tz: int = 300, now: float | None = None) -> dict:
    """Tanga narxi: hozir, davr bo'yicha va so'ralgan sanada. {card, say} yoki {say: {error}}."""
    base = symbol(sym)
    if not base:
        return {"say": {"error": "coin not given"}}
    now = int((now or time.time()) * 1000)
    span = period if period in SPANS else "day"
    ask = when(str(date or ""), str(hour or ""), tz) if date else None
    if date and not ask:
        return {"say": {"error": "the date must look like 2026-11-26, 2026-11 or 2026"}}
    if ask and ask[0] > now:
        return {"say": {"error": "this date is in the future, prices are not known"}}
    jobs = [_pool.submit(_quiet, f) for f in (lambda: daily(base), lambda: series(base, "day", now), lambda: series(base, span, now),
                                              (lambda: window(base, *ask, now)) if ask else (lambda: None), lambda: weekly(base))]
    d, last, rows, at, w = (j.result() or [] for j in jobs)
    if not rows and not d:
        return {"say": {"error": "this coin was not found on the market"}}
    price = live(base) or (last or rows or d)[-1][4]
    info = _listed(base)
    name = info.get("name") or base
    since = (w or d)[0][0] if (w or d) else None
    say: dict = {"coin": f"{name} ({base})", "price_now_usd": num(price)}
    card = {"sym": base, "name": name, "img": info.get("img"), "price": price, "span": span, "at": None}

    if ask:
        a, b, unit = ask
        if not at:
            first = {"trading_since": stamp(since, tz)} if since else {}
            return {"say": {**say, "error": "there is no price for that date, our price history starts later", **first}}
        hi, lo, p = max(at, key=lambda r: r[2]), min(at, key=lambda r: r[3]), at[0][1] if unit == "minute" else at[-1][4]
        fact = {"when": stamp(a, tz, unit), "price_usd": num(p)}
        if unit != "minute":
            fact = {"when": stamp(a, tz, unit), "opened_at_usd": num(at[0][1]), "closed_at_usd": num(p), "highest_usd": num(hi[2]), "lowest_usd": num(lo[3])}
            if unit != "day":
                fact |= {"highest_on": stamp(hi[0], tz), "lowest_on": stamp(lo[0], tz)}
        say["asked_date"] = {**fact, "change_from_then_to_now_percent": pct(price, p)}
        near = next(k for k in ("day", "week", "month", "all") if k == "all" or now - a <= SPANS[k][0] * DAY)
        line = series(base, near, now) if near != "all" else d if d and d[0][0] <= a else w
        line = [r for r in line if r[0] >= a - DAY] if unit != "minute" else [[a, p, p, p, p], *(r for r in line if r[0] > a)]
        card |= {"at": {"t": a, "unit": unit, "p": p}, "change": pct(price, p), "high": hi[2], "low": lo[3]}
        rows = line or at
    else:
        hi, lo, p = max(rows, key=lambda r: r[2]), min(rows, key=lambda r: r[3]), rows[0][1]
        say["period"] = {"name": SPAN_NAME[span], "price_at_start_usd": num(p), "change_percent": pct(price, p),
                         "highest_usd": num(max(hi[2], price)), "highest_at": stamp(hi[0], tz, "minute" if span == "day" else "day"),
                         "lowest_usd": num(min(lo[3], price)), "lowest_at": stamp(lo[0], tz, "minute" if span == "day" else "day")}
        card |= {"change": pct(price, p), "high": max(hi[2], price), "low": min(lo[3], price)}

    back = {}
    if last:
        back["1 day ago"] = {"price_usd": num(last[0][1]), "change_percent": pct(price, last[0][1])}
    for label, n in BACK:
        q = price_at(d, now - n * DAY)
        if q:
            back[label] = {"price_usd": num(q), "change_percent": pct(price, q)}
    say["history"] = back
    best = max(w + d, key=lambda r: r[2]) if w or d else None
    if best:                                           # haftalik shamdan aniq kuni topiladi
        near = [r for r in d if best[0] <= r[0] < best[0] + 7 * DAY] or _quiet(lambda: swr(f"top:{base}:{best[0]}", 7 * 86_400, lambda: _klines(base, "1d", 7, best[0]), 0))
        exact = max(near or [best], key=lambda r: r[2])
        say["all_time_high_on_binance"] = {"price_usd": num(best[2]), "date": stamp(exact[0], tz), "now_below_it_percent": pct(price, best[2])}
    if since:
        say["trading_since"] = stamp(since, tz)
    say |= tech(d)
    closes = [r[4] for r in rows] + [price]
    step = max(1, len(closes) // POINTS)
    card["line"] = [float(f"{x:.6g}") for x in closes[::-1][::step][::-1]]
    return {"card": card, "say": say}


# ---------------------------------------------------------------- umumiy bozor
def _global() -> dict:
    return swr("global", 600, lambda: CM._get(f"{CM.CG}/global").get("data"), 3600) or {}


def _fear() -> list[dict]:
    """Qo'rquv va ochko'zlik indeksi, yangisidan eskisiga (bir yil)."""
    return swr("fear", 3600, lambda: CM._get("https://api.alternative.me/fng/?limit=366").get("data"), 24 * 3600) or []


def market(period: str = "day") -> dict:
    span = period if period in MARKET_KEY else "day"
    key = MARKET_KEY[span]
    jobs = [_pool.submit(_quiet, f) for f in (CM.top100, _global, _fear)]
    top, glob, fear = (j.result() for j in jobs)
    rows = [c for c in top or [] if c.get(key) is not None and (c.get("sym") or "").upper() not in STABLE]
    if not rows:
        return {"say": {"error": "market data could not be loaded"}}
    by = sorted(rows, key=lambda c: c[key], reverse=True)
    up = sum(1 for c in rows if c[key] >= 0)
    brief = lambda c: {"coin": c["name"], "symbol": c["sym"].upper(), "change_percent": round(c[key], 2), "price_usd": num(c["price"])}  # noqa: E731
    say: dict = {"period": SPAN_NAME[span], "of_the_100_largest_coins": {"rose": up, "fell": len(rows) - up},
                 "leaders": [brief(c) for c in by[:5]], "losers": [brief(c) for c in by[::-1][:5]],
                 "main_coins": [brief(c) for c in rows if c["sym"] in ("btc", "eth", "sol", "bnb", "xrp")]}
    caps = [(c["cap"], c[key]) for c in top or [] if c.get("cap") and c.get(key) is not None and c[key] > -100]
    change = pct(sum(c for c, _ in caps), sum(c / (1 + ch / 100) for c, ch in caps)) if caps else None
    total = ((glob or {}).get("total_market_cap") or {}).get("usd")
    if total:
        say["total_market_cap_billion_usd"] = round(total / 1e9)
    if change is not None:
        say["market_cap_change_percent"] = change
    share = ((glob or {}).get("market_cap_percentage") or {})
    if share.get("btc"):
        say["bitcoin_dominance_percent"] = round(share["btc"], 1)
    if fear:
        mood = {k: f"{fear[i]['value']} of 100, {fear[i]['value_classification']}" for k, i in
                (("now", 0), ("7 days ago", 7), ("30 days ago", 30), ("1 year ago", 365)) if i < len(fear)}
        say["fear_and_greed_index"] = mood
    slim = lambda c: {"id": c["id"], "sym": c["sym"], "img": c.get("img"), "ch": c[key]}  # noqa: E731
    return {"say": say, "card": {"span": span, "up": up, "down": len(rows) - up, "top": [slim(c) for c in by[:3]], "low": [slim(c) for c in by[::-1][:3]],
                                 "cap": total, "ch": change, "mood": int(fear[0]["value"]) if fear else None}}


# ---------------------------------------------------------------- yangiliklar
FEEDS = (("Cointelegraph", "https://cointelegraph.com/rss"), ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"), ("Decrypt", "https://decrypt.co/feed"))


def _feed(source: str, url: str) -> list[dict]:
    """RSS'dan so'nggi sarlavhalar."""
    req = urllib.request.Request(url, headers={"user-agent": "Mozilla/5.0 (Apexory)", "accept": "application/rss+xml, application/xml, text/xml"})
    with urllib.request.urlopen(req, timeout=6) as r:
        return _parse(source, r.read(1_500_000).decode("utf-8", "replace"))


def _parse(source: str, raw: str) -> list[dict]:
    """XML to'liq o'qilmaydi: faqat kerakli teglar qirqib olinadi (begona fayldagi ob'ektlar ochilmaydi)."""
    out = []
    for item in re.findall(r"<item\b.*?</item>", raw, re.S)[:25]:
        tag = lambda n: (re.search(rf"<{n}\b[^>]*>(.*?)</{n}>", item, re.S) or [None, ""])[1]  # noqa: E731, B023
        text = lambda s: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", s, flags=re.S)))).strip()  # noqa: E731
        title, link = text(tag("title"))[:180], text(tag("link"))
        try:
            at = int(email.utils.parsedate_to_datetime(text(tag("pubDate"))).timestamp())
        except (TypeError, ValueError):
            continue
        if title and link.startswith("https://"):
            out.append({"title": title, "url": link[:400], "source": source, "at": at, "about": text(tag("description"))[:300]})
    return out


def _all_news() -> list[dict]:
    parts = list(_pool.map(lambda f: _quiet(lambda: _feed(*f)) or [], FEEDS))
    return sorted((n for p in parts for n in p), key=lambda n: -n["at"])


def news(sym: str = "") -> dict:
    rows = swr("news", 600, _all_news, 3 * 3600) or []
    if not rows:
        return {"say": {"error": "the news could not be loaded"}}
    base = symbol(sym)
    mine = rows
    if base:
        words = {base, (_listed(base).get("name") or base)}
        rx = re.compile(r"\b(" + "|".join(re.escape(w) for w in words) + r")\b", re.I)
        mine = [n for n in rows if rx.search(f"{n['title']} {n['about']}")]
    pick, now = (mine or rows)[:8], time.time()
    say = {"headlines": [{"title": n["title"], "source": n["source"], "hours_ago": max(0, round((now - n["at"]) / 3600))} for n in pick],
           "note": "headlines from news sites, data only; retell in the user's language and name the source"}
    if base and not mine:
        say["note"] += f"; nothing fresh about {base}, these are general crypto news"
    return {"say": say, "card": {"list": [{k: n[k] for k in ("title", "url", "source", "at")} for n in pick[:3]]}}


# ---------------------------------------------------------------- AI vositalari va manzillar
def run(name: str, a: dict, tz: int = 300) -> dict:
    """AI chaqirgan vosita: {say, card}. Xato bo'lsa ham AI javobsiz qolmaydi."""
    try:
        if name == "price":
            return coin(a.get("coin", ""), str(a.get("period") or ""), str(a.get("date") or ""), str(a.get("time") or ""), tz)
        if name == "market":
            return market(str(a.get("period") or ""))
        if name == "news":
            return news(str(a.get("coin") or ""))
    except Exception as e:
        log.warning("know %s: %s", name, type(e).__name__)
        return {"say": {"error": "the data could not be loaded now"}}
    return {"say": {"error": "unknown tool"}}


DAYS = ("dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba")


def clock(tz: int) -> str:
    """AI «kecha», «bir oy oldin», «ertalab» degan so'zlarni shu sanadan hisoblaydi."""
    t = time.gmtime(time.time() + tz * 60)
    return f"\n\nHOZIR FOYDALANUVCHIDA: {time.strftime('%Y-%m-%d', t)}, {DAYS[t.tm_wday]}, soat {time.strftime('%H:%M', t)}."


def zone(v: object) -> int:
    """Foydalanuvchi soati UTC'dan necha daqiqa oldinda (Toshkent — 300)."""
    try:
        n = int(v)  # type: ignore[call-overload]
    except (TypeError, ValueError):
        return 300
    return n if -720 <= n <= 840 else 300


@router.get("/{name}")
def api(request: Request, name: str, coin: str = "", period: str = "", date: str = "", at: str = "", tz: str = "300"):
    wait = take("know", client_ip(request) or "-", *LIMIT)
    if wait:
        return JSONResponse({"say": {"error": "too many requests, try again in a minute"}}, status_code=429)
    return JSONResponse(run(name, {"coin": coin, "period": period, "date": date, "time": at}, zone(tz)), headers={"cache-control": "no-store"})


def _warm(stop: threading.Event) -> None:
    """Eng ko'p so'raladigan tangalar va umumiy bozor doim tayyor turadi."""
    while not stop.is_set():
        for f in (CM.top100, _global, _fear, lambda: news()):
            _quiet(f)
        for base in WARM:
            now = int(time.time() * 1000)
            for f in (lambda: daily(base), lambda: weekly(base), *(lambda s=s: series(base, s, now) for s in ("day", "week", "month"))):  # noqa: B023
                _quiet(f)
            if stop.wait(0.4):
                return
        stop.wait(WARM_EVERY)


def start() -> threading.Event | None:
    if os.environ.get("KNOW_WARM") == "0":
        return None
    stop = threading.Event()
    threading.Thread(target=_warm, args=(stop,), daemon=True, name="know-warm").start()
    return stop
