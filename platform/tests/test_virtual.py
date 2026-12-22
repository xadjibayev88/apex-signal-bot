"""Virtual hisob: $100 dan boshlanadi, birjaga chiqmaydi, har kimniki alohida, natija haqiqiy narxdan."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/v.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    monkeypatch.setenv("APEX_FREE_ALL", "0")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import engine, main, virtual
    px = {"BTCUSDT": 100.0, "ETHUSDT": 10.0}
    monkeypatch.setattr(engine.public, "mark_price", lambda sym: px[sym])
    monkeypatch.setattr(engine.public, "all_mark_prices", lambda: dict(px))
    with TestClient(main.app) as cl:
        cl.post("/api/auth/register", json={"email": "admin@b.uz", "password": "12345678"})
        cl.post("/api/auth/logout")
        cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678"})
        yield cl, main, virtual, px


def signal(main, sym="BTCUSDT", side="LONG", entry=100, targets=(102, 104, 106), stop=98, lev=10, **kw):
    with main.Session() as s:
        g = main.Signal(symbol=sym, side=side, entry=entry, targets=list(targets), stop=stop, leverage=lev, note="x", **kw)
        s.add(g)
        s.commit()
        return g.id


def buy(cl, sid, amount):
    return cl.post("/api/virtual/open", json={"signal": sid, "amount": amount})


def test_start_and_guest(c):
    cl, *_ = c
    d = cl.get("/api/virtual").json()
    assert d["equity"] == d["free"] == 100 and d["trades"] == [] and d["curve"] == [] and not d["canReset"]
    cl.post("/api/auth/logout")
    assert cl.get("/api/virtual").status_code == 401
    assert buy(cl, 1, 10).status_code == 401
    assert cl.post("/api/virtual/reset").status_code == 401


def test_open_uses_market_price_and_fee(c):
    cl, main, v, px = c
    px["BTCUSDT"] = 101.0                     # signal 100 da chiqqan, foydalanuvchi 101 da kirdi
    d = buy(cl, signal(main), 20).json()
    t = d["trades"][0]
    assert t["entry"] == 101 and t["leverage"] == 10 and t["open"]
    assert d["used"] == 20 and d["equity"] == round(100 - 20 * 10 * 0.0004, 2)
    assert d["free"] == pytest.approx(79.92)


def test_full_win_math(c):
    cl, main, v, px = c
    buy(cl, signal(main), 20)
    for p in (102.0, 104.0, 106.0):
        px["BTCUSDT"] = p
        v.tick()
    d = cl.get("/api/virtual").json()
    gross = 2.0 * (2 * .5 + 4 * .3 + 6 * .2)   # qty = 20*10/100 = 2
    fees = 0.0004 * (200 + 2 * (102 * .5 + 104 * .3 + 106 * .2))
    assert d["equity"] == d["free"] == pytest.approx(100 + gross - fees, abs=.011)
    assert d["n"] == d["w"] == 1 and d["used"] == 0 and d["trades"][0]["note"] == "TP3"
    assert [x["v"] for x in d["curve"]] == [100, d["equity"]]


def test_stop_loss_and_breakeven(c):
    cl, main, v, px = c
    buy(cl, signal(main), 20)
    px["BTCUSDT"] = 97.0
    v.tick()
    d = cl.get("/api/virtual").json()
    assert d["l"] == 1 and d["equity"] == pytest.approx(100 - 4 - .0004 * (200 + 196), abs=.011)
    px["ETHUSDT"] = 10.0
    buy(cl, signal(main, "ETHUSDT", "SHORT", 10, (9, 8), 10.5, 5), 10)
    px["ETHUSDT"] = 9.0
    v.tick()
    px["ETHUSDT"] = 10.2                       # TP1'dan keyin stop kirish narxida
    v.tick()
    t = next(x for x in cl.get("/api/virtual").json()["trades"] if x["base"] == "ETH")
    assert not t["open"] and t["pnl"] > 0 and "zararsiz" in t["note"]


def test_signal_close_closes_virtual(c):
    cl, main, v, px = c
    sid = signal(main)
    buy(cl, sid, 10)
    px["BTCUSDT"] = 101.0
    v.tick()
    assert cl.get("/api/virtual").json()["trades"][0]["open"]
    with main.Session() as s:
        main.eng.close_signal(s, s.get(main.Signal, sid))
        s.commit()
    v.tick()
    t = cl.get("/api/virtual").json()["trades"][0]
    assert not t["open"] and t["note"] == "signal bilan yopildi" and t["pnl"] == pytest.approx(1 - .0004 * 201, abs=.011)


def test_refusals(c):
    cl, main, v, px = c
    sid = signal(main)
    for bad in (0, -5, "x", None, "nan", "inf", .5):
        assert buy(cl, sid, bad).status_code == 400
    assert buy(cl, 999, 10).status_code == 404
    assert buy(cl, sid, 100).status_code == 409        # komissiyaga joy yo'q
    assert buy(cl, signal(main, premium=True), 10).status_code == 403
    assert buy(cl, signal(main, status="tp1"), 10).status_code == 409
    assert buy(cl, signal(main, closed=main._dt.now(main._tz.utc)), 10).status_code == 409
    px["BTCUSDT"] = 97.0
    assert buy(cl, sid, 10).status_code == 409         # narx stopdan o'tgan
    px["BTCUSDT"] = 100.0
    assert buy(cl, sid, 10).status_code == 200
    assert buy(cl, sid, 10).status_code == 409         # bitta signal — bitta savdo
    assert len(cl.get("/api/virtual").json()["trades"]) == 1


def test_max_open_and_overspend(c):
    cl, main, v, px = c
    assert buy(cl, signal(main), 90).status_code == 200
    assert buy(cl, signal(main), 20).status_code == 409
    for _ in range(4):
        assert buy(cl, signal(main), 1).status_code == 200
    r = buy(cl, signal(main), 1)
    assert r.status_code == 409 and "5 ta" in r.json()["message"]


def test_reset_only_when_empty_and_keeps_history(c):
    cl, main, v, px = c
    assert cl.post("/api/virtual/reset").status_code == 409
    buy(cl, signal(main, targets=(110,), stop=95.6, lev=20), 99)
    assert cl.post("/api/virtual/reset").status_code == 409
    px["BTCUSDT"] = 95.55
    v.tick()
    d = cl.get("/api/virtual").json()
    assert d["equity"] < 15
    buy_id = signal(main, "ETHUSDT", "LONG", 10, (11,), 9.6, 20)
    assert buy(cl, buy_id, 9).status_code == 200
    px["ETHUSDT"] = 9.5
    v.tick()
    d = cl.get("/api/virtual").json()
    assert d["canReset"] and d["equity"] < 5
    d = cl.post("/api/virtual/reset").json()
    assert d["equity"] == 100 and d["round"] == 2 and d["trades"] == []
    with main.Session() as s:
        assert len(list(s.scalars(main.select(v.VirtualTrade)))) == 2


def test_isolated_from_real_accounts(c):
    """Virtual savdo haqiqiy savdolar, hamyon va boshqa foydalanuvchiga ta'sir qilmaydi; birjaga hech narsa ketmaydi."""
    cl, main, v, px = c
    before = cl.get("/api/wallet").json()["balance"]
    main.eng._client_for = lambda *_: (_ for _ in ()).throw(AssertionError("birjaga murojaat"))
    buy(cl, signal(main), 50)
    px["BTCUSDT"] = 97.0
    v.tick()
    assert cl.get("/api/wallet").json()["balance"] == before
    with main.Session() as s:
        assert not list(s.scalars(main.select(main.Trade)))
    assert cl.get("/api/stats").json()["mine"]["closed"] == 0
    cl.post("/api/auth/logout")
    cl.post("/api/auth/register", json={"email": "b@b.uz", "password": "12345678"})
    assert cl.get("/api/virtual").json()["equity"] == 100
