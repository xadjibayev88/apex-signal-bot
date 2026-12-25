import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/m.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    from fastapi.testclient import TestClient
    from app import main, coins_market as market
    market._cache.clear()
    return TestClient(main.app), market


COIN = {"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "image": "https://x/btc.png", "market_cap_rank": 1,
        "current_price": 100000.0, "price_change_percentage_24h_in_currency": 1.5, "market_cap": 2e12,
        "total_volume": 3e10, "sparkline_in_7d": {"price": [float(i) for i in range(168)]}}


def test_top_list_is_slim_and_cached(c, monkeypatch):
    cl, m = c
    calls = []
    monkeypatch.setattr(m, "_get", lambda url, timeout=8.0: calls.append(url) or [COIN])
    a = cl.get("/api/market").json()["coins"][0]
    assert a["sym"] == "btc" and a["rank"] == 1 and a["img"].endswith("btc.png") and 30 < len(a["spark"]) <= 60
    cl.get("/api/market")
    assert len(calls) == 1  # ikkinchi so'rov keshdan


def test_stale_copy_when_upstream_fails(c, monkeypatch):
    cl, m = c
    monkeypatch.setattr(m, "_get", lambda url, timeout=8.0: [COIN])
    cl.get("/api/market")
    m._cache["top100"] = (0, m._cache["top100"][1])  # muddati o'tgan

    def boom(url, timeout=8.0):
        raise OSError("down")
    monkeypatch.setattr(m, "_get", boom)
    assert cl.get("/api/market").json()["coins"][0]["id"] == "bitcoin"


def test_bad_coin_id_and_days_rejected(c):
    cl, _ = c
    assert cl.get("/api/market/..%2Fetc").status_code in (400, 404)
    assert cl.get("/api/market/bitcoin?days=99").status_code == 400


def test_coin_detail_candles_from_binance(c, monkeypatch):
    cl, m = c

    def fake(url, timeout=8.0):
        if "klines" in url:
            assert "SOLUSDT" in url and "interval=1h" in url
            return [[1000 * i, "1", "2", "0.5", str(1.5 + i)] + [0] * 7 for i in range(168)]
        return {"id": "solana", "symbol": "sol", "name": "Solana", "image": {"large": "L"}, "market_cap_rank": 7,
                "description": {"en": "<b>Solana</b> is fast."}, "links": {"homepage": ["", "https://solana.com"]},
                "market_data": {"current_price": {"usd": 60.0}}}
    monkeypatch.setattr(m, "_get", fake)
    d = cl.get("/api/market/solana?days=7&sym=sol").json()
    assert d["info"]["desc"] == "Solana is fast." and d["info"]["home"] == "https://solana.com"
    assert len(d["candles"]) == 168 and d["candles"][-1][:5] == [167000, 1.0, 2.0, 0.5, 168.5]


def test_coin_page_survives_info_rate_limit(c, monkeypatch):
    """CoinGecko 429 bersa ham sahifa ochiladi: ma'lumot ro'yxatdan, grafik Binance'dan."""
    cl, m = c
    m._cache["top100"] = (9e18, [{"id": "solana", "sym": "sol", "name": "Solana", "img": "I", "rank": 7, "price": 60.3}])

    def fake(url, timeout=8.0):
        if "klines" in url:
            return [[1, "1", "2", "0.5", "1.5"]]
        raise OSError("429")
    monkeypatch.setattr(m, "_get", fake)
    d = cl.get("/api/market/solana?days=1&sym=sol").json()
    assert d["info"]["name"] == "Solana" and d["info"]["rank"] == 7 and d["candles"] == [[1, 1.0, 2.0, 0.5, 1.5]]


def test_coin_icon_resolves_and_redirects(c, monkeypatch):
    cl, m = c
    monkeypatch.setattr(m, "_get", lambda url, timeout=8.0: {"coins": [
        {"symbol": "ZK", "market_cap_rank": 300, "large": "https://img/zk2.png"},
        {"symbol": "ZK", "market_cap_rank": 90, "large": "https://img/zk.png"}]})
    r = cl.get("/api/coin-icon/zk", follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"] == "https://img/zk.png"
    assert cl.get("/api/coin-icon/..x", follow_redirects=False).status_code in (400, 404)
