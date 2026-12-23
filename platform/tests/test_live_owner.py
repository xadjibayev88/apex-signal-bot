"""LIVE_ACCESS=owner: real savdo faqat egasining hisobida (egasi 2026-12-23). Birja soxta: real buyurtma yuborilmaydi."""
from test_stage3 import FakeX, c, connect  # noqa: F401


def _setup(cl, main, monkeypatch, owner_tg="111"):
    connect(cl, main, monkeypatch)
    monkeypatch.setattr(main.eng, "Binance", FakeX)
    monkeypatch.setattr(main.eng.public, "mark_price", lambda s: 100.0)
    monkeypatch.setenv("LIVE_TRADING_ENABLED", "1")
    monkeypatch.setenv("LIVE_ACCESS", "owner")
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", owner_tg)
    with main.Session() as s:
        a = s.get(main.User, 1)
        a.telegram_id = 111
        k = s.query(main.ApiKey).one()
        b = main.User(email="b@b.uz", name="B", password_hash="", telegram_id=222, is_admin=True)      # admin bo'lsa ham egasi emas
        s.add(b)
        s.flush()
        k2 = main.ApiKey(user_id=b.id, label="x", key_enc=k.key_enc, secret_enc=k.secret_enc, key_hint="z", testnet=False)
        s.add(k2)
        s.flush()
        s.add(main.Bot(user_id=b.id, name="Avto-savdo", mode="live", active=True, api_key_id=k2.id))
        s.commit()
        return b.id


def _send(main):
    FakeX.calls = []
    with main.Session() as s:
        g = main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[102, 104], stop=97, leverage=5)
        s.add(g)
        s.flush()
        out = main.eng.broadcast_signal(s, g)
        s.commit()
        return out, [t.user_id for t in s.query(main.Trade).filter_by(mode="live", status="open")]


def test_only_owner_account_trades(c, monkeypatch):  # noqa: F811
    cl, main = c
    other = _setup(cl, main, monkeypatch)
    out, users = _send(main)
    assert out["opened"] == 1 and users == [1]
    assert len([x for x in FakeX.calls if x[0] == "market"]) == 1 and ("cond", "STOP_MARKET") in FakeX.calls
    assert any("faqat ilova egasi" in x for x in out["skipped"])
    from app import compliance
    with main.Session() as s:
        assert compliance.live_for(s, 1) and not compliance.live_for(s, other) and not compliance.live_for(s, None)
    assert cl.get("/api/me").json()["mode"] == "live" and cl.get("/api/autotrade").json()["live"] is True
    assert cl.get("/api/wallet").json()["live"] is False


def test_demo_lock_and_missing_owner_stop_everything(c, monkeypatch):  # noqa: F811
    cl, main = c
    _setup(cl, main, monkeypatch, owner_tg="")
    out, users = _send(main)
    assert out["opened"] == 0 and users == [] and not [x for x in FakeX.calls if x[0] == "market"]
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", "111")
    monkeypatch.setenv("TRADING_MODE", "demo")
    assert cl.get("/api/me").json()["mode"] == "virtual"


def test_owner_results_not_shared_with_pool(c, monkeypatch):  # noqa: F811
    cl, main = c
    _setup(cl, main, monkeypatch)
    from app import wallet
    hit = []
    monkeypatch.setattr(wallet, "allocate", lambda s, t: hit.append(t))
    t = type("T", (), {"bot_id": 1, "mode": "live"})()
    wallet._on_closed(None, t)
    assert hit == []
    monkeypatch.setenv("LIVE_ACCESS", "")
    wallet._on_closed(None, t)
    assert hit == [t]
