"""Ochiq bozor ma'lumoti bir nechta manbadan: server Binance bloklagan regionda bo'lsa ham ilova ishlaydi.

Tartib: Binance Futures -> Binance ochiq ma'lumot API (data-api.binance.vision) -> OKX -> Bybit.
Ishlagan manba eslab qolinadi; xato bo'lsa keyingisiga o'tiladi. Barcha manbalar bir xil ko'rinishga keltiriladi:
  tickers_24h()  -> [{"symbol","lastPrice","priceChangePercent","quoteVolume"}]
  klines()       -> [[open_ms, o, h, l, c, vol, close_ms], ...] eskidan yangiga
Top-200: CoinMarketCap (CMC_API_KEY bo'lsa) yoki CoinGecko bo'yicha kapitalizatsiya, bozorda bor USDT juftliklari bilan kesishma.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from .binance import Binance, ExchangeError

log = logging.getLogger("apex.market")
UA = {"User-Agent": "Mozilla/5.0 (ApexTrader)", "Accept": "application/json"}
TF_MS = {"1m": 60_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000}
STABLE = {"USDT", "USDC", "DAI", "FDUSD", "TUSD", "USDE", "PYUSD", "USDD", "BUSD", "USD1", "RLUSD", "USDS", "USDP", "GUSD",
          "FRAX", "LUSD", "USDX", "USDB", "EURC", "EURT", "USTC", "SUSDE", "USDY", "USD0", "BFUSD", "USDF", "USDG", "XAUT", "PAXG",
          "WBTC", "WETH", "STETH", "WSTETH", "WEETH", "CBBTC", "RETH", "METH", "EZETH", "WBETH", "BTCB", "LBTC", "SOLVBTC",
          "JITOSOL", "MSOL", "BNSOL", "WBNB", "WTRX", "CLBTC", "TBTC", "RSETH", "OSETH", "SAVAX", "LSETH", "WEETH"}


def http_json(url: str, headers: dict | None = None, timeout: int = 12):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raise ExchangeError(e.code, f"{urllib.parse.urlsplit(url).netloc} HTTP {e.code}") from None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise ExchangeError("NET", f"{urllib.parse.urlsplit(url).netloc} {type(e).__name__}") from None


# ---------------------------------------------------------------- manbalar
class BinanceFutures:
    name = "binance-futures"

    def __init__(self):
        self.x = Binance()

    def tickers(self):
        return self.x.tickers_24h()

    def prices(self):
        return self.x.all_mark_prices()

    def price(self, symbol):
        return self.x.mark_price(symbol)

    def klines(self, symbol, tf, limit):
        return [r[:7] for r in self.x._request("GET", "/fapi/v1/klines", {"symbol": symbol, "interval": tf, "limit": limit})]

    def rules(self, symbol):
        return self.x.rules(symbol)


class BinanceData:
    """Binance spot ochiq ma'lumot domeni: savdo emas, faqat narxlar (ko'p regionlarda ochiq)."""
    name = "binance-data"
    base = "https://data-api.binance.vision/api/v3"

    def tickers(self):
        return http_json(f"{self.base}/ticker/24hr?type=FULL")

    def prices(self):
        return {p["symbol"]: float(p["price"]) for p in http_json(f"{self.base}/ticker/price")}

    def price(self, symbol):
        return float(http_json(f"{self.base}/ticker/price?symbol={symbol}")["price"])

    def klines(self, symbol, tf, limit):
        return [r[:7] for r in http_json(f"{self.base}/klines?symbol={symbol}&interval={tf}&limit={limit}")]

    def rules(self, symbol):
        return None


class OKX:
    name = "okx"
    base = "https://www.okx.com/api/v5/market"
    BAR = {"1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1H", "2h": "2H", "4h": "4H", "1d": "1Dutc"}

    @staticmethod
    def _sym(inst):   # BTC-USDT-SWAP -> BTCUSDT
        p = inst.split("-")
        return p[0] + p[1] if len(p) >= 2 and p[1] == "USDT" else None

    def tickers(self):
        out = []
        for t in http_json(f"{self.base}/tickers?instType=SWAP")["data"]:
            sym = self._sym(t["instId"])
            last, op = float(t["last"] or 0), float(t["open24h"] or 0)
            if sym and last:
                out.append({"symbol": sym, "lastPrice": last, "priceChangePercent": (last - op) / op * 100 if op else 0.0,
                            "quoteVolume": float(t.get("volCcy24h") or 0) * last})
        return out

    def prices(self):
        return {t["symbol"]: float(t["lastPrice"]) for t in self.tickers()}

    def price(self, symbol):
        inst = symbol.removesuffix("USDT") + "-USDT-SWAP"
        return float(http_json(f"{self.base}/ticker?instId={inst}")["data"][0]["last"])

    def klines(self, symbol, tf, limit):
        inst = symbol.removesuffix("USDT") + "-USDT-SWAP"
        rows = http_json(f"{self.base}/candles?instId={inst}&bar={self.BAR[tf]}&limit={min(limit, 300)}")["data"]
        step = TF_MS[tf]
        return [[int(r[0]), r[1], r[2], r[3], r[4], r[5], int(r[0]) + step - 1] for r in reversed(rows)]

    def rules(self, symbol):
        return None


class Bybit:
    name = "bybit"
    base = "https://api.bybit.com/v5/market"
    IV = {"1m": "1", "5m": "5", "15m": "15", "30m": "30", "1h": "60", "2h": "120", "4h": "240", "1d": "D"}

    def tickers(self):
        out = []
        for t in http_json(f"{self.base}/tickers?category=linear")["result"]["list"]:
            if t["symbol"].endswith("USDT") and float(t.get("lastPrice") or 0):
                out.append({"symbol": t["symbol"], "lastPrice": float(t["lastPrice"]),
                            "priceChangePercent": float(t.get("price24hPcnt") or 0) * 100,
                            "quoteVolume": float(t.get("turnover24h") or 0)})
        return out

    def prices(self):
        return {t["symbol"]: float(t["lastPrice"]) for t in self.tickers()}

    def price(self, symbol):
        return float(http_json(f"{self.base}/tickers?category=linear&symbol={symbol}")["result"]["list"][0]["lastPrice"])

    def klines(self, symbol, tf, limit):
        rows = http_json(f"{self.base}/kline?category=linear&symbol={symbol}&interval={self.IV[tf]}&limit={min(limit, 1000)}")
        step = TF_MS[tf]
        return [[int(r[0]), r[1], r[2], r[3], r[4], r[5], int(r[0]) + step - 1] for r in reversed(rows["result"]["list"])]

    def rules(self, symbol):
        return None


ALL = {"binance-futures": BinanceFutures, "binance-data": BinanceData, "okx": OKX, "bybit": Bybit}


# ---------------------------------------------------------------- birlashtiruvchi
class PublicMarket:
    """engine.public o'rnida: mark_price / all_mark_prices / tickers_24h / rules / klines."""

    def __init__(self, providers=None):
        names = [x.strip() for x in os.environ.get("MARKET_SOURCES", ",".join(ALL)).split(",") if x.strip() in ALL]
        self.providers = providers if providers is not None else [ALL[n]() for n in names]
        self.active = 0
        self.lock = threading.Lock()
        self.errors: dict[str, str] = {}

    @property
    def source(self) -> str:
        return self.providers[self.active].name if self.providers else "-"

    def _call(self, method, *args):
        n = len(self.providers)
        last = None
        for k in range(n):
            i = (self.active + k) % n
            p = self.providers[i]
            try:
                out = getattr(p, method)(*args)
            except (ExchangeError, KeyError, IndexError, TypeError, ValueError) as e:
                self.errors[p.name] = str(e)
                last = e
                continue
            if i != self.active and method in ("tickers", "prices"):   # faqat umumiy so'rov ishlasa manba almashadi
                with self.lock:
                    log.warning("Bozor manbai: %s -> %s", self.source, p.name)
                    self.active = i
            return out
        raise last if isinstance(last, ExchangeError) else ExchangeError("NET", f"bozor manbalari ishlamadi: {last}")

    def tickers_24h(self):
        return self._call("tickers")

    def all_mark_prices(self):
        return self._call("prices")

    def mark_price(self, symbol):
        return self._call("price", symbol)

    def klines(self, symbol, tf, limit=300):
        return self._call("klines", symbol, tf, limit)

    def rules(self, symbol):
        p = self.providers[self.active] if self.providers else None
        try:
            return p.rules(symbol) if p else None
        except ExchangeError:
            return None


# ---------------------------------------------------------------- top-200 (kapitalizatsiya)
def top_by_market_cap(n: int = 500) -> list[str]:
    """Tanga belgilari kapitalizatsiya tartibida. CMC kaliti bo'lsa CoinMarketCap, aks holda CoinGecko."""
    key = os.environ.get("CMC_API_KEY", "")
    if key:
        try:
            data = http_json(f"https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest?limit={n}&sort=market_cap",
                             {"X-CMC_PRO_API_KEY": key})["data"]
            return [c["symbol"].upper() for c in sorted(data, key=lambda c: c.get("cmc_rank") or 10**9)]
        except (ExchangeError, KeyError, TypeError) as e:
            log.warning("CoinMarketCap: %s", e)
    out: list[str] = []
    for page in (1, 2, 3):
        data = http_json("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc"
                         f"&per_page=250&page={page}")
        out += [c["symbol"].upper() for c in data]
        if len(out) >= n:
            break
        time.sleep(2)   # CoinGecko bepul limiti: daqiqasiga bir necha so'rov
    return out[:n]


def base_of(symbol: str) -> str:
    """1000PEPEUSDT -> PEPE, BTCUSDT -> BTC."""
    b = symbol.removesuffix("USDT")
    for pre in ("1000000", "1000", "1M"):
        if b.startswith(pre) and len(b) > len(pre) and not b[len(pre):].isdigit():
            return b[len(pre):]
    return b


def binance_futures_bases() -> set[str]:
    """Binance USDT-M Futures'da savdodagi tangalar. Avval Binance'ning o'zi, u bloklangan bo'lsa CoinGecko ro'yxati."""
    try:
        info = Binance()._request("GET", "/fapi/v1/exchangeInfo")
        out = {base_of(s["symbol"]) for s in info["symbols"] if s.get("status") == "TRADING"
               and s.get("contractType") == "PERPETUAL" and s.get("quoteAsset") == "USDT"}
        if out:
            return out
    except (ExchangeError, KeyError, TypeError) as e:
        log.info("Binance Futures ro'yxati to'g'ridan-to'g'ri olinmadi (%s), CoinGecko'dan", e)
    data = http_json("https://api.coingecko.com/api/v3/derivatives/exchanges/binance_futures?include_tickers=unexpired")
    out = {base_of(t["symbol"]) for t in data.get("tickers", [])
           if str(t.get("symbol", "")).endswith("USDT") and t.get("contract_type", "perpetual") == "perpetual"}
    if not out:
        raise ExchangeError("NET", "Binance Futures ro'yxati bo'sh")
    return out


def build_universe(caps: list[str], tickers: list[dict], limit: int = 200, allowed: set[str] | None = None) -> list[str]:
    """Kapitalizatsiya ro'yxatini bozordagi USDT juftliklariga bog'laydi (1000PEPE kabi prefikslar ham)."""
    have = {t["symbol"] for t in tickers}
    out, seen = [], set()
    for c in caps:
        if c in STABLE or c in seen or (allowed is not None and c not in allowed):
            continue
        seen.add(c)
        for sym in (f"{c}USDT", f"1000{c}USDT", f"1000000{c}USDT", f"1M{c}USDT"):
            if sym in have:
                out.append(sym)
                break
        if len(out) >= limit:
            break
    return out


class Universe:
    """Savdo va skaner uchun top-N juftliklar, 6 soatda bir yangilanadi. Kapitalizatsiya olinmasa hajm bo'yicha."""

    def __init__(self, market: PublicMarket, size: int | None = None, ttl: int = 6 * 3600, caps_fn=top_by_market_cap,
                 futures_fn=binance_futures_bases):
        self.market, self.ttl, self.caps_fn, self.futures_fn = market, ttl, caps_fn, futures_fn
        self.futures_only = os.environ.get("MARKET_BINANCE_FUTURES_ONLY", "1") == "1"
        self.allowed: set[str] | None = None
        self.size = size or int(os.environ.get("MARKET_TOP_N", "200"))
        self.symbols: list[str] = []
        self.source = ""
        self.t = 0.0

    def get(self, tickers: list[dict] | None = None) -> list[str]:
        if self.symbols and time.time() - self.t < self.ttl:
            return self.symbols
        if time.time() - getattr(self, "t_fail", 0) < 60:   # manba ishlamasa har so'rovda qayta urinmaslik
            return self.symbols
        try:
            tickers = tickers if tickers is not None else self.market.tickers_24h()
        except ExchangeError:
            return self.symbols
        if not tickers:
            return self.symbols
        if self.futures_only:
            try:
                self.allowed = self.futures_fn()
            except (ExchangeError, KeyError, TypeError) as e:
                log.warning("Binance Futures ro'yxati olinmadi: %s", e)
                if self.allowed is None:
                    self.t_fail = time.time()
                    return self.symbols   # ro'yxatsiz futures'da yo'q tangalarni ko'rsatmaymiz; keyingi so'rovda qayta urinadi
        allowed = self.allowed if self.futures_only else None
        if allowed is not None:
            tickers = [t for t in tickers if base_of(t["symbol"]) in allowed]
        try:
            caps = self.caps_fn(max(self.size * 2 + 100, 500))   # birjada yo'qlari ko'p: chuqurroq ro'yxat
            syms = build_universe(caps, tickers, self.size, allowed)
            src = "market-cap"
        except (ExchangeError, KeyError, TypeError) as e:
            log.warning("Kapitalizatsiya olinmadi (%s): hajm bo'yicha", e)
            syms = []
        if len(syms) < 20:   # kapitalizatsiya manbai ishlamasa: 24 soatlik hajm bo'yicha
            rows = sorted((t for t in tickers if t["symbol"].endswith("USDT")
                           and t["symbol"].removesuffix("USDT") not in STABLE), key=lambda t: -float(t["quoteVolume"]))
            syms, src = [t["symbol"] for t in rows[:self.size]], "volume"
        self.symbols, self.source, self.t = syms, src, time.time()
        log.info("Top-%s juftliklar: %s ta (%s, %s)", self.size, len(syms), src, self.market.source)
        return syms
