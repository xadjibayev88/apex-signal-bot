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


def test_coin_detail(c, monkeypatch):
    cl, m = c

    def fake(url, timeout=8.0):
        if "market_chart" in url:
            return {"prices": [[1000 * i, 100.0 + i] for i in range(400)]}
        return {"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "image": {"large": "L"}, "market_cap_rank": 1,
                "description": {"en": "<b>Bitcoin</b> is money."}, "links": {"homepage": ["", "https://bitcoin.org"]},
                "market_data": {"current_price": {"usd": 1.0}, "ath": {"usd": 2.0}, "circulating_supply": 19e6}}
    monkeypatch.setattr(m, "_get", fake)
    d = cl.get("/api/market/bitcoin?days=7").json()
    assert d["info"]["desc"] == "Bitcoin is money." and d["info"]["home"] == "https://bitcoin.org"
    assert 100 < len(d["chart"]) <= 170 and d["chart"][-1][1] == 499.0
