"""Market bo'limi (egasi 2026-12-19): eng yirik 100 ta kripto, asl logotiplari bilan.

Ma'lumot CoinGecko'ning ochiq API'sidan olinadi va serverda keshlanadi (ro'yxat 90 s,
grafik 5 daqiqa, tanga ma'lumoti 1 soat), shunda ilova tez ochiladi va limitga tushmaydi.
CoinGecko javob bermasa, oxirgi saqlangan nusxa qaytariladi. Bu savdo maslahati emas.
"""
from __future__ import annotations

import json
import re
import threading
import time
import urllib.parse
import urllib.request

from fastapi import APIRouter
from fastapi.responses import JSONResponse, RedirectResponse, Response

router = APIRouter(prefix="/api/market")
CG = "https://api.coingecko.com/api/v3"
_cache: dict[str, tuple[float, object]] = {}
_lock = threading.Lock()
DAYS = {"1": 1, "7": 7, "30": 30, "365": 365}
ID_RE = re.compile(r"^[a-z0-9-]{1,80}$")


def _get(url: str, timeout: float = 8.0):
    req = urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "Apexory/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


_busy: set[str] = set()


def _renew(key: str, fetch) -> None:
    try:
        val = fetch()
        with _lock:
            _cache[key] = (time.time(), val)
    except Exception:
        pass                                           # eski nusxa turaveradi, keyingi so'rov yana urinadi
    finally:
        with _lock:
            _busy.discard(key)


def cached(key: str, ttl: float, fetch, stale: float = 0):
    """Keshdan oladi; muddati o'tgan bo'lsa yangilaydi, xato bo'lsa eski nusxani qaytaradi.
    `stale` — muddatidan shuncha soniya o'tgan nusxa darhol qaytadi, yangisi orqa fonda olinadi (hech kim kutmaydi)."""
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        fresh = bool(hit) and now - hit[0] < ttl
        soon = bool(hit) and not fresh and now - hit[0] < ttl + stale
        first = soon and key not in _busy
        if first:
            _busy.add(key)
    if fresh:
        return hit[1]
    if soon:
        if first:
            threading.Thread(target=_renew, args=(key, fetch), daemon=True, name="market-renew").start()
        return hit[1]
    try:
        val = fetch()
    except Exception:
        if hit:
            return hit[1]
        raise
    with _lock:
        _cache[key] = (now, val)
    return val


def _slim(c: dict) -> dict:
    spark = (c.get("sparkline_in_7d") or {}).get("price") or []
    step = max(1, len(spark) // 42)
    return {
        "id": c.get("id"), "sym": (c.get("symbol") or "").lower(), "name": c.get("name"),
        "img": c.get("image"), "rank": c.get("market_cap_rank"), "price": c.get("current_price"),
        "ch24": c.get("price_change_percentage_24h_in_currency", c.get("price_change_percentage_24h")),
        "ch7": c.get("price_change_percentage_7d_in_currency"),
        "ch30": c.get("price_change_percentage_30d_in_currency"), "ch1y": c.get("price_change_percentage_1y_in_currency"),
        "cap": c.get("market_cap"), "vol": c.get("total_volume"),
        "high": c.get("high_24h"), "low": c.get("low_24h"),
        "spark": [round(x, 8) for x in spark[::step]],
    }


def top100() -> list[dict]:
    def fetch():
        q = urllib.parse.urlencode({"vs_currency": "usd", "order": "market_cap_desc", "per_page": 100, "page": 1,
                                    "sparkline": "true", "price_change_percentage": "24h,7d,30d,1y"})
        return [_slim(c) for c in _get(f"{CG}/coins/markets?{q}")]
    return cached("top100", 90, fetch, stale=600)


BINANCE = ("https://data-api.binance.vision", "https://api.binance.com")
KLINE = {1: ("15m", 96), 7: ("1h", 168), 30: ("4h", 180), 365: ("1d", 365)}
SYM_RE = re.compile(r"^[a-z0-9]{1,15}$")


def candles(coin: str, sym: str, days: int) -> list[list[float]]:
    """Sham grafik [vaqt, ochilish, eng yuqori, eng past, yopilish, hajm]: avval Binance (SYMUSDT), bo'lmasa CoinGecko OHLC."""
    def fetch():
        iv, n = KLINE[days]
        if sym and sym != "usdt" and SYM_RE.match(sym):
            for host in BINANCE:
                try:
                    rows = _get(f"{host}/api/v3/klines?symbol={sym.upper()}USDT&interval={iv}&limit={n}", timeout=6.0)
                    if isinstance(rows, list) and rows:
                        return [[int(r[0]), *(float(x) for x in r[1:6])] for r in rows]      # 6-qiymat — hajm
                except Exception:
                    continue
        rows = _get(f"{CG}/coins/{coin}/ohlc?vs_currency=usd&days={days}")
        return [[int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4])] for r in rows][-120:]
    return cached(f"kl:{coin}:{sym}:{days}", 120 if days == 1 else 600, fetch)


def chart(coin: str, days: int) -> list[list[float]]:
    def fetch():
        d = _get(f"{CG}/coins/{coin}/market_chart?vs_currency=usd&days={days}")
        pts = d.get("prices") or []
        step = max(1, -(-len(pts) // 160))
        return [[int(t), round(p, 8)] for t, p in pts[::step]] + ([[int(pts[-1][0]), round(pts[-1][1], 8)]] if pts else [])
    return cached(f"chart:{coin}:{days}", 300 if days > 1 else 120, fetch)


def info(coin: str) -> dict:
    def fetch():
        q = "localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false"
        c = _get(f"{CG}/coins/{coin}?{q}")
        md = c.get("market_data") or {}
        usd = lambda k: (md.get(k) or {}).get("usd")  # noqa: E731
        desc = re.sub(r"<[^>]+>", "", ((c.get("description") or {}).get("en") or "")).strip()
        links = c.get("links") or {}
        home = next((u for u in links.get("homepage") or [] if u), None)
        return {
            "id": c.get("id"), "sym": (c.get("symbol") or "").lower(), "name": c.get("name"),
            "img": (c.get("image") or {}).get("large"), "rank": c.get("market_cap_rank"),
            "price": usd("current_price"), "cap": usd("market_cap"), "vol": usd("total_volume"),
            "ath": usd("ath"), "athDate": (md.get("ath_date") or {}).get("usd"), "atl": usd("atl"),
            "fdv": usd("fully_diluted_valuation"), "circ": md.get("circulating_supply"),
            "total": md.get("total_supply"), "max": md.get("max_supply"),
            "ch24": md.get("price_change_percentage_24h"), "ch7": md.get("price_change_percentage_7d"),
            "ch30": md.get("price_change_percentage_30d"), "ch1y": md.get("price_change_percentage_1y"),
            "high": usd("high_24h"), "low": usd("low_24h"),
            "desc": desc[:900], "home": home, "cats": [x for x in (c.get("categories") or []) if x][:4],
        }
    return cached(f"info:{coin}", 3600, fetch)


def _err() -> JSONResponse:
    return JSONResponse({"message": "Bozor ma'lumoti hozir olinmadi. Birozdan so'ng qayta urinib ko'ring."}, status_code=503)


@router.get("")
def api_top():
    try:
        return {"coins": [{k: v for k, v in c.items() if k not in ("ch30", "ch1y")} for c in top100()], "at": int(time.time())}
    except Exception:
        return _err()


def _from_list(coin: str) -> dict | None:
    hit = _cache.get("top100")
    for c in (hit[1] if hit else []):
        if c.get("id") == coin:
            return {**c, "img": c.get("img"), "desc": "", "home": None, "cats": []}
    return None


@router.get("/{coin}")
def api_coin(coin: str, days: str = "1", sym: str = ""):
    """Tanga sahifasi. Ma'lumot qismi ishlamasa ham sham grafik qaytadi (va aksincha) — sahifa bo'sh qolmaydi."""
    sym = sym.lower()
    if not ID_RE.match(coin) or days not in DAYS or (sym and not SYM_RE.match(sym)):
        return JSONResponse({"message": "Noto'g'ri so'rov"}, status_code=400)
    try:
        inf = info(coin)
    except Exception:
        inf = _from_list(coin)
    try:
        kl = candles(coin, sym or (inf or {}).get("sym", ""), DAYS[days])
    except Exception:
        kl = []
    if not inf and not kl:
        return _err()
    return {"info": inf, "candles": kl}


icon_router = APIRouter(prefix="/api/coin-icon")


def icon_url(sym: str) -> str | None:
    """Tanga belgisi bo'yicha asl logotip manzili: avval top 100 ro'yxatidan, keyin CoinGecko qidiruvidan (7 kun kesh)."""
    hit = _cache.get("top100")
    for c in (hit[1] if hit else []):
        if c.get("sym") == sym and c.get("img"):
            return c["img"]

    def fetch():
        d = _get(f"{CG}/search?query={urllib.parse.quote(sym)}")
        coins = [c for c in d.get("coins") or [] if (c.get("symbol") or "").lower() == sym]
        coins.sort(key=lambda c: c.get("market_cap_rank") or 10 ** 9)
        return (coins[0].get("large") or coins[0].get("thumb")) if coins else ""
    return cached(f"icon:{sym}", 7 * 86400, fetch) or None


@icon_router.get("/{sym}")
def api_icon(sym: str):
    sym = re.sub(r"^1000+(?=[a-z])", "", sym.lower())      # Binance: 1000PEPE, 1000000MOG — belgisi asl tanganiki
    if not SYM_RE.match(sym):
        return Response(status_code=400)
    try:
        url = icon_url(sym)
    except Exception:
        url = None
    if not url or not url.startswith("https://"):
        return Response(status_code=404, headers={"cache-control": "public, max-age=3600"})
    return RedirectResponse(url, status_code=302, headers={"cache-control": "public, max-age=86400"})
