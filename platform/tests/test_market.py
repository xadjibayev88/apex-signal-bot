import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import market as mk  # noqa: E402
from app.binance import ExchangeError  # noqa: E402


class Dead:
    name = "dead"

    def __getattr__(self, item):
        def fail(*a):
            raise ExchangeError(451, "Service unavailable from a restricted location")
        return fail


def fake_http(routes):
    def http(url, headers=None, timeout=12):
        for k, v in routes.items():
            if k in url:
                return v
        raise ExchangeError("NET", url)
    return http


OKX_T = {"data": [{"instId": "BTC-USDT-SWAP", "last": "100", "open24h": "80", "volCcy24h": "10"},
                  {"instId": "PEPE-USDT-SWAP", "last": "0.00001", "open24h": "0.00001", "volCcy24h": "1000000000"},
                  {"instId": "BTC-USD-SWAP", "last": "100", "open24h": "80", "volCcy24h": "10"}]}
OKX_C = {"data": [["1800000", "2", "3", "1", "2.5", "9", "0", "0", "0"], ["900000", "1", "2", "0.5", "2", "8", "0", "0", "1"]]}


def test_okx_normalized(monkeypatch):
    monkeypatch.setattr(mk, "http_json", fake_http({"tickers?instType=SWAP": OKX_T, "candles": OKX_C}))
    t = mk.OKX().tickers()
    assert [x["symbol"] for x in t] == ["BTCUSDT", "PEPEUSDT"]
    assert t[0]["priceChangePercent"] == pytest.approx(25) and t[0]["quoteVolume"] == 1000
    k = mk.OKX().klines("BTCUSDT", "15m", 300)
    assert k[0][0] == 900000 and k[0][6] == 900000 + 900000 - 1 and k[-1][4] == "2.5"   # eskidan yangiga


def test_bybit_normalized(monkeypatch):
    monkeypatch.setattr(mk, "http_json", fake_http({
        "tickers?category=linear": {"result": {"list": [{"symbol": "ETHUSDT", "lastPrice": "3000", "price24hPcnt": "-0.02",
                                                         "turnover24h": "5e8"}]}},
        "kline": {"result": {"list": [["120000", "1", "2", "0", "1.5", "5", "0"], ["60000", "1", "1", "1", "1", "1", "0"]]}}}))
    t = mk.Bybit().tickers()[0]
    assert t["priceChangePercent"] == pytest.approx(-2) and t["quoteVolume"] == 5e8
    assert mk.Bybit().klines("ETHUSDT", "1m", 10)[0][0] == 60000


def test_fallback_switches_to_working_source(monkeypatch):
    monkeypatch.setattr(mk, "http_json", fake_http({"tickers?instType=SWAP": OKX_T, "ticker?instId=BTC": {"data": [{"last": "101"}]}}))
    m = mk.PublicMarket([Dead(), mk.OKX()])
    assert m.all_mark_prices()["BTCUSDT"] == 100
    assert m.source == "okx" and "451" in m.errors["dead"]
    assert m.mark_price("BTCUSDT") == 101


def test_all_sources_down_raises():
    with pytest.raises(ExchangeError):
        mk.PublicMarket([Dead(), Dead()]).tickers_24h()


def test_universe_by_market_cap_skips_stables_and_maps_1000_prefix():
    tickers = [{"symbol": s, "quoteVolume": 1} for s in ("BTCUSDT", "ETHUSDT", "1000PEPEUSDT", "USDCUSDT", "XRPUSDT")]
    caps = ["BTC", "ETH", "USDT", "USDC", "XRP", "NOTLISTED", "PEPE"]
    assert mk.build_universe(caps, tickers, 200) == ["BTCUSDT", "ETHUSDT", "XRPUSDT", "1000PEPEUSDT"]
    assert mk.build_universe(caps, tickers, 2) == ["BTCUSDT", "ETHUSDT"]


def test_base_of_and_futures_only_universe(monkeypatch):
    assert [mk.base_of(x) for x in ("1000PEPEUSDT", "BTCUSDT", "1000000MOGUSDT", "1INCHUSDT")] == ["PEPE", "BTC", "MOG", "1INCH"]
    tickers = [{"symbol": s, "quoteVolume": 1} for s in ("BTCUSDT", "ETHUSDT", "PEPEUSDT", "SPOTONLYUSDT")]
    u = mk.Universe(mk.PublicMarket([]), size=10, caps_fn=lambda n: ["BTC", "ETH", "SPOTONLY", "PEPE"],
                    futures_fn=lambda: {"BTC", "ETH", "PEPE"})
    assert u.get(tickers) == ["BTCUSDT", "ETHUSDT", "PEPEUSDT"]


def test_futures_list_from_coingecko_when_binance_blocked(monkeypatch):
    class Blocked:
        def _request(self, *a, **k):
            raise ExchangeError(0, "restricted location")
    monkeypatch.setattr(mk, "Binance", Blocked)
    monkeypatch.setattr(mk, "http_json", fake_http({"derivatives/exchanges/binance_futures": {"tickers": [
        {"symbol": "BTCUSDT", "contract_type": "perpetual"}, {"symbol": "1000PEPEUSDT", "contract_type": "perpetual"},
        {"symbol": "BTCUSD_PERP", "contract_type": "perpetual"}, {"symbol": "ETHUSDT_260327", "contract_type": "futures"}]}}))
    assert mk.binance_futures_bases() == {"BTC", "PEPE"}


def test_no_futures_list_shows_nothing_rather_than_wrong_coins():
    def down():
        raise ExchangeError("NET", "x")
    u = mk.Universe(mk.PublicMarket([]), size=10, caps_fn=lambda n: ["BTC"], futures_fn=down)
    assert u.get([{"symbol": "BTCUSDT", "quoteVolume": 1}]) == []


def test_universe_falls_back_to_volume_when_caps_fail():
    def no_caps(n):
        raise ExchangeError(429, "rate limit")
    tickers = [{"symbol": f"C{i}USDT", "quoteVolume": i} for i in range(300)] + [{"symbol": "USDCUSDT", "quoteVolume": 10**9}]
    u = mk.Universe(mk.PublicMarket([]), size=200, caps_fn=no_caps, futures_fn=lambda: {f"C{i}" for i in range(300)})
    syms = u.get(tickers)
    assert len(syms) == 200 and syms[0] == "C299USDT" and "USDCUSDT" not in syms and u.source == "volume"
    assert u.get([]) == syms     # kesh


def test_universe_uses_market_cap():
    tickers = [{"symbol": f"C{i}USDT", "quoteVolume": i} for i in range(50)]
    u = mk.Universe(mk.PublicMarket([]), size=30, caps_fn=lambda n: [f"C{i}" for i in range(49, -1, -1)],
                    futures_fn=lambda: {f"C{i}" for i in range(50)})
    syms = u.get(tickers)
    assert len(syms) == 30 and syms[0] == "C49USDT" and u.source == "market-cap"
