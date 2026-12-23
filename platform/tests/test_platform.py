import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/t.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test-secret")
    monkeypatch.setenv("PAPER_TRADING", "1")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from app import engine, main

    class FakePublic:
        prices = {"BTCUSDT": 100.0}

        def mark_price(self, sym):
            return self.prices[sym]

        def all_mark_prices(self):
            return dict(self.prices)

        def tickers_24h(self):
            return []

    fake = FakePublic()
    monkeypatch.setattr(engine, "public", fake)
    from fastapi.testclient import TestClient
    with TestClient(main.app) as c:
        yield c, engine, main, fake


def signup(c, email="boss@x.uz"):
    return c.post("/signup", data={"email": email, "password": "parol12345", "agree": "1"}, follow_redirects=False)


def test_first_user_is_admin_and_gets_paper_balance(env):
    c, engine, main, _ = env
    assert signup(c).status_code == 303
    with main.Session() as s:
        u = s.query(main.User).one()
        assert u.is_admin and u.paper_balance == 10000
    assert c.get("/dashboard").status_code == 200


def test_signal_opens_paper_bot_and_targets_close_it(env):
    c, engine, main, fake = env
    signup(c)
    c.post("/bots", data={"name": "B", "mode": "paper", "size_pct": 10, "leverage": 5, "max_positions": 3,
                          "max_daily_loss_pct": 10, "breakeven_after_tp1": "1"})
    r = c.post("/admin/signals", data={"symbol": "BTC", "side": "LONG", "targets": "102, 104, 106", "stop": "95",
                                       "leverage": 5}, follow_redirects=False)
    assert r.status_code == 303
    with main.Session() as s:
        trades = s.query(main.Trade).all()
        user_t = [t for t in trades if t.mode == "paper"][0]
        assert user_t.margin == pytest.approx(1000)          # 10% of 10000
        assert user_t.qty == pytest.approx(50)               # 1000*5/100
    for p in (102.5, 104.1):                                 # TP1, TP2
        fake.prices["BTCUSDT"] = p
        engine.tick()
    with main.Session() as s:
        t = s.query(main.Trade).filter_by(mode="paper").one()
        assert t.tp_hit == 2 and t.stop == 100.0 and t.status == "open"
    fake.prices["BTCUSDT"] = 99.0                            # zararsiz stop
    engine.tick()
    with main.Session() as s:
        t = s.query(main.Trade).filter_by(mode="paper").one()
        assert t.status == "closed"
        assert t.realized_pnl == pytest.approx(25 * 2 + 15 * 4)   # 50% @+2, 30% @+4, 20% @0
        u = s.query(main.User).one()
        assert u.paper_balance == pytest.approx(10000 + 110 - t.fees)
        sig = s.query(main.Signal).one()
        assert sig.status == "tp2" and sig.closed is not None


def test_stop_loss_and_validation(env):
    c, engine, main, fake = env
    signup(c)
    r = c.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 100, "stop": 105,
                               "targets": "110", "mode": "paper"}, follow_redirects=False)
    with main.Session() as s:
        assert s.query(main.Trade).count() == 0              # stop narxdan yuqori: rad etildi
    c.post("/trade", data={"symbol": "BTCUSDT", "side": "SHORT", "leverage": 2, "margin": 100, "stop": 110,
                           "targets": "90", "mode": "paper"})
    fake.prices["BTCUSDT"] = 111
    engine.tick()
    with main.Session() as s:
        t = s.query(main.Trade).one()
        assert t.status == "closed" and t.note == "stop"
        assert t.realized_pnl == pytest.approx(-20)          # qty 2, -10 per coin


def test_stop_beyond_liquidation_rejected(env):
    _, engine, _, _ = env
    with pytest.raises(engine.TradeError):
        engine.validate("LONG", 100, 80, [110], 10)          # 20% * 10x = 200% marja


def test_live_blocked_by_default(env):
    c, engine, main, _ = env
    signup(c)
    c.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 100, "stop": 95,
                           "targets": "110", "mode": "live"})
    with main.Session() as s:
        assert s.query(main.Trade).count() == 0


def test_withdrawal_key_rejected(env, monkeypatch):
    c, engine, main, _ = env
    signup(c)

    class FakeX:
        def __init__(self, *a, **k): pass
        def sync_time(self): pass
        def balance(self): return 50.0
        def restrictions(self): return {"enableFutures": True, "enableWithdrawals": True}

    monkeypatch.setattr(main, "Binance", FakeX)
    c.post("/keys", data={"api_key": "a" * 40, "api_secret": "b" * 40})
    with main.Session() as s:
        assert s.query(main.ApiKey).count() == 0


def test_users_cannot_touch_others_trades(env):
    c, engine, main, _ = env
    signup(c)
    c.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 100, "stop": 95,
                           "targets": "110", "mode": "paper"})
    c.post("/logout")
    signup(c, "b@x.uz")
    assert c.post("/trades/1/close").status_code == 404
    assert c.post("/admin/signals", data={"symbol": "BTC", "side": "LONG", "targets": "110", "stop": "95"}).status_code == 403


def test_all_pages_render(env):
    c, engine, main, _ = env
    assert c.get("/").status_code == 200
    signup(c)
    c.post("/bots", data={"name": "B", "mode": "paper"})
    c.post("/admin/signals", data={"symbol": "BTC", "side": "LONG", "targets": "102 104", "stop": "95", "note": "test"})
    c.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 100, "stop": 95,
                           "targets": "110", "mode": "paper"})
    for p in ("/dashboard", "/markets", "/trade", "/bots", "/keys", "/signals", "/admin", "/login", "/signup"):
        r = c.get(p)
        assert r.status_code == 200, p
