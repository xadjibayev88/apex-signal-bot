import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/s.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    monkeypatch.setenv("APEX_FREE_ALL", "0")  # pullik tartib kodi saqlangan — shu yerda sinaladi
    monkeypatch.setenv("LOGIN_BOT_TOKEN", "1:x")
    monkeypatch.setenv("LOGIN_BOT_USERNAME", "apex_bot")
    monkeypatch.setenv("PAY_CARD_NUMBER", "8600 0000 0000 0000")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main
    with TestClient(main.app) as cl:
        yield cl, main


def test_me_register_login(c):
    cl, main = c
    me = cl.get("/api/me").json()
    assert me["user"] is None and me["billing"]["plans"][0]["usd"] == 9 and "card" not in me["billing"]["providers"]
    assert me["auth"]["telegramBot"] == "apex_bot" and me["auth"]["telegramApp"] is False
    assert cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "short"}).status_code == 400
    assert cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678", "name": "Ali"}).json()["ok"]
    me = cl.get("/api/me").json()
    assert me["user"]["name"] == "Ali" and me["admin"] is True and me["plan"] == "year"   # birinchi foydalanuvchi — admin
    cl.post("/api/auth/logout")
    assert cl.get("/api/me").json()["user"] is None
    assert cl.post("/api/auth/login", json={"email": "a@b.uz", "password": "bad"}).status_code == 401
    assert cl.post("/api/auth/login", json={"email": "a@b.uz", "password": "12345678"}).json()["ok"]


def test_signals_lock_and_stats(c):
    cl, main = c
    with main.Session() as s:
        s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104, 108], stop=96, leverage=20, note="x", premium=True))
        s.add(main.Signal(symbol="ETHUSDT", side="SHORT", entry=10, targets=[9], stop=11, leverage=20, note="x"))
        s.commit()
    d = cl.get("/api/signals").json()["signals"]
    prem = next(g for g in d if g["base"] == "BTC")
    free = next(g for g in d if g["base"] == "ETH")
    assert prem["locked"] and "entry" not in prem
    assert not free["locked"] and free["entry"] == 10 and free["stopPct"] == 10.0
    st = cl.get("/api/stats").json()
    assert st["open"] == 2 and st["mine"] is None


def test_telegram_code_flow(c):
    cl, main = c
    from app import auth
    r = cl.post("/api/auth/telegram/start").json()
    assert r["bot"] == "apex_bot"
    assert cl.get(f"/api/auth/telegram/check?code={r['code']}").json()["status"] == "pending"
    auth.confirm_login(r["code"], {"id": 55, "name": "Vali", "username": "", "photo": ""})
    assert cl.get(f"/api/auth/telegram/check?code={r['code']}").json()["status"] == "ok"
    assert cl.post("/api/auth/telegram", json={"loginCode": r["code"]}).json()["ok"]
    me = cl.get("/api/me").json()
    assert me["user"]["provider"] == "telegram" and me["telegram"]["linked"]
    assert cl.post("/api/me/notify", json={"on": False}).json()["notify"] is False


def test_key_connect_enables_autotrade(c, monkeypatch):
    cl, main = c
    cl.post("/api/auth/register", json={"email": "t@b.uz", "password": "12345678"})

    class FakeX:
        def __init__(self, *a, **k): pass
        def sync_time(self): pass
        def balance(self): return 250.0
        def restrictions(self): return {"enableFutures": True, "enableWithdrawals": False}
    monkeypatch.setattr(main, "Binance", FakeX)
    assert cl.get("/api/autotrade").json() == {"bot": None, "live": False}
    r = cl.post("/api/keys", json={"apiKey": "k" * 30, "apiSecret": "s" * 30})
    assert r.json()["balance"] == 250.0
    bot = cl.get("/api/autotrade").json()["bot"]
    assert bot["active"] and bot["leverage"] == 20 and bot["sizePct"] == 5
    assert cl.post("/api/autotrade", json={"sizePct": 10, "maxPositions": 2}).json()["bot"]["sizePct"] == 10
    assert cl.post("/api/autotrade", json={"active": False}).json()["bot"]["active"] is False
    kid = cl.get("/api/keys").json()["keys"][0]["id"]
    cl.delete(f"/api/keys/{kid}")
    assert cl.get("/api/autotrade").json()["bot"]["active"] is False


def test_autotrade_premium_only(c, monkeypatch):
    cl, main = c
    cl.post("/api/auth/register", json={"email": "admin@b.uz", "password": "12345678"})   # birinchi = admin
    cl.post("/api/auth/logout")
    cl.post("/api/auth/register", json={"email": "free@b.uz", "password": "12345678"})

    class FakeX:
        def __init__(self, *a, **k): pass
        def sync_time(self): pass
        def balance(self): return 100.0
        def restrictions(self): return {"enableFutures": True, "enableWithdrawals": False}
    monkeypatch.setattr(main, "Binance", FakeX)
    assert cl.post("/api/keys", json={"apiKey": "k" * 30, "apiSecret": "s" * 30}).status_code == 200   # kalitni hamma ulaydi
    assert cl.get("/api/autotrade").json()["bot"]["active"] is False                                  # lekin bot o'chiq
    r = cl.post("/api/autotrade", json={"active": True})
    assert r.status_code == 402 and "Premium" in r.json()["message"]


def test_usdt_receipt_order(c, monkeypatch):
    cl, main = c
    monkeypatch.setenv("PAY_USDT_TRC20", "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E")
    cl.post("/api/auth/register", json={"email": "adm@b.uz", "password": "12345678"})
    cl.post("/api/auth/logout")
    cl.post("/api/auth/register", json={"email": "u@b.uz", "password": "12345678"})
    me = cl.get("/api/me").json()
    assert "usdt_trc20" in me["billing"]["providers"] and me["billing"]["usdt"]["trc20"].startswith("TJM")
    png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    oid = cl.post("/api/billing/card", json={"plan": "month", "receipt": png, "kind": "usdt_trc20"}).json()["id"]
    assert cl.get(f"/api/billing/order?id={oid}").json()["status"] == "review"
    with main.Session() as s:
        assert main.bl.decide_order(s, oid, True)
        s.commit()
    assert cl.get("/api/me").json()["plan"] == "month"


def test_admin_can_close_signal_others_cannot(client_factory=None):
    import pytest
    from app import spa_api, engine as eng
    from app.db import Session, Signal, User
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    with Session() as s:
        sig = Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[110], stop=95, leverage=10, note="t", premium=False)
        s.add(sig); s.commit(); sid = sig.id
    r = c.post(f"/api/signals/{sid}/close")
    assert r.status_code == 403
    c.post("/api/auth/register", json={"email": "boss@example.com", "password": "secret123", "name": "Boss"})
    with Session() as s:
        u = s.query(User).filter_by(email="boss@example.com").one(); u.is_admin = True; s.commit()
    r = c.post(f"/api/signals/{sid}/close")
    assert r.status_code == 200 and r.json()["ok"]
    with Session() as s:
        assert s.get(Signal, sid).closed is not None
    assert c.post(f"/api/signals/{sid}/close").status_code == 409


def test_signal_search_and_monthly_stats(c):
    cl, main = c
    from datetime import datetime, timezone
    t = datetime(2026, 11, 3, tzinfo=timezone.utc)
    with main.Session() as s:
        s.add(main.Signal(symbol="ALGOUSDT", side="SHORT", entry=1, targets=[0.9, 0.8], stop=1.1, note="x", status="tp2", result_pct=30, closed=t))
        s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104], stop=96, note="x", status="stopped", result_pct=-40, closed=t))
        s.add(main.Signal(symbol="ETHUSDT", side="LONG", entry=10, targets=[11], stop=9, note="x"))
        s.commit()
    get = lambda q: [g["base"] for g in cl.get("/api/signals" + q).json()["signals"]]
    assert get("?q=algo") == ["ALGO"]
    assert get("?res=win") == ["ALGO"] and get("?res=loss") == ["BTC"] and get("?res=open") == ["ETH"]
    assert get("?q=%25'%3B") == ["ETH", "BTC", "ALGO"]   # belgilar tozalanadi
    st = cl.get("/api/stats").json()
    assert st["months"] == [{"m": "2026-11", "n": 2, "w": 1, "sum": -10.0, "wr": 50}]
    assert st["dist"] == {"tp1": 0, "tp2": 1, "tp3": 0, "stop": 1, "be": 0}
    assert {r["base"]: r["tp"] for r in st["recent"]} == {"ALGO": 2, "BTC": 0}


def test_price_alerts(c, monkeypatch):
    cl, main = c
    from app import alerts
    assert cl.get("/api/alerts").status_code == 401
    cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678", "name": "Ali"})
    monkeypatch.setattr(main.eng.public, "mark_price", lambda sym: 100.0)
    monkeypatch.setattr(main.eng.public, "rules", lambda sym: None if sym == "NOPEUSDT" else object())
    assert cl.post("/api/alerts", json={"symbol": "nope", "price": "1"}).status_code == 404
    r = cl.post("/api/alerts", json={"symbol": "btc", "price": "110"}).json()
    assert r["alert"]["symbol"] == "BTCUSDT" and r["alert"]["above"] is True and r["telegram"] is False
    assert cl.post("/api/alerts", json={"symbol": "btc", "price": "90,5"}).json()["alert"]["above"] is False
    assert cl.post("/api/alerts", json={"symbol": "btc", "price": "100"}).status_code == 400
    assert cl.post("/api/alerts", json={"symbol": "", "price": "1"}).status_code == 400
    with main.Session() as s:
        s.get(main.User, 1).telegram_id = 777
        s.commit()
    sent = []
    assert alerts.check({"BTCUSDT": 105}, send=lambda ids, txt: sent.append((ids, txt))) == 0
    assert alerts.check({"BTCUSDT": 111}, send=lambda ids, txt: sent.append((ids, txt))) == 1
    assert sent[0][0] == [777] and "$BTC 110 dan yuqoriga chiqdi" in sent[0][1]
    assert alerts.check({"BTCUSDT": 120}, send=lambda ids, txt: sent.append((ids, txt))) == 0   # bir marta
    lst = cl.get("/api/alerts").json()["alerts"]
    assert [a["fired"] is not None for a in lst] == [False, True]
    assert cl.delete(f"/api/alerts/{lst[0]['id']}").json()["ok"]
    assert len(cl.get("/api/alerts").json()["alerts"]) == 1


def test_stats_sim_100(c):
    """«$100 bilan boshlanganda»: har yopilgan signalga balansning 10% i marja, natija ketma-ket qo'shiladi."""
    from datetime import datetime, timedelta, timezone
    cl, main = c
    t0 = datetime(2026, 11, 30, 8, 0, tzinfo=timezone.utc)
    with main.Session() as s:
        for i, r in enumerate([100.0, -50.0, 20.0]):
            s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104], stop=96, leverage=20, note="x",
                              status="tp1" if r > 0 else "stopped", result_pct=r,
                              created=t0 + timedelta(hours=i), closed=t0 + timedelta(hours=i, minutes=30)))
        s.add(main.Signal(symbol="ETHUSDT", side="SHORT", entry=10, targets=[9], stop=11, leverage=20, note="ochiq"))
        s.commit()
    sim = cl.get("/api/stats").json()["sim"]
    exp = 100 * 1.10 * 0.95 * 1.02
    assert sim["start"] == 100 and sim["n"] == 3 and sim["sizePct"] == 10
    assert abs(sim["value"] - round(exp, 2)) < 0.01
    assert sim["since"] == int(t0.timestamp() * 1000)
    assert sim["low"] == 100.0


def test_candles_endpoint_ohlcv_cached_and_stale(monkeypatch):
    """TradingView grafigi: hajm bilan 6 ustun, 30 s kesh, birja uzilsa oxirgi ko'rinish qaytadi."""
    from app import main as M
    from app import spa_api as sp
    sp._CANDLES.clear()
    calls = []

    def klines(sym, tf, n):
        calls.append((sym, tf, n))
        if len(calls) > 1:
            raise OSError("down")
        return [[1000, "1", "3", "0.5", "2", "10", 1999]]
    monkeypatch.setattr(M.eng.public, "klines", klines, raising=False)
    d = sp.candles("btc", "1h")
    assert d == {"symbol": "BTCUSDT", "tf": "1h", "k": [[1000, 1.0, 3.0, 0.5, 2.0, 10.0]]} and calls == [("BTCUSDT", "1h", 300)]
    assert sp.candles("BTC", "1h") is d and len(calls) == 1                     # keshdan
    sp._CANDLES[("BTCUSDT", "1h")] = (0, d)
    assert sp.candles("BTC", "1h") is d and len(calls) == 2                     # eskirgan bo'lsa ham bo'sh qolmaydi
    assert sp.candles("eth", "7m").status_code == 503 and calls[-1] == ("ETHUSDT", "15m", 300)


def test_signal_detail(c):
    """«So'nggi natijalar» qatori: yopilgan signal qayerda va nima uchun tugagani."""
    cl, M = c
    from app import engine
    from app.db import Session, Signal, Trade
    M.all_prices = lambda: {}

    def run(prices, close=False):
        with Session() as s:
            g = Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[102.5, 103.75, 105], stop=97.5, leverage=20)
            s.add(g)
            s.flush()
            t = engine.open_trade(s, user=None, symbol="BTCUSDT", side="LONG", leverage=20, stop=97.5, targets=[102.5, 103.75, 105], mode="reference", signal=g, price=100)
            s.flush()
            t = t or s.query(Trade).filter_by(signal_id=g.id).one()
            for p in prices:
                engine.apply_price(s, t, p)
                engine._sync_signal(s, t)
            if close:
                engine.close_trade(s, t, price=prices[-1] if prices else 101, note="signal muallifi yopdi")
                engine._sync_signal(s, t)
            s.commit()
            return cl.get(f"/api/signals/{g.id}").json()
    d = run([102.6, 99.9])                       # TP1, keyin kirish narxida
    assert (d["how"], d["exit"], d["tp"], d["split"]) == ("be", 100, 1, [50, 30, 20]) and 23 < d["result"] < 26
    d = run([106])                               # hamma maqsad
    assert (d["how"], d["exit"], d["tp"]) == ("tp", 105, 3) and 64 < d["result"] < 68
    d = run([97])
    assert (d["how"], d["exit"], d["tp"]) == ("stop", 97.5, 0) and -53 < d["result"] < -49
    d = run([101], close=True)
    assert (d["how"], d["exit"]) == ("manual", 101) and d["closed"] and d["entry"] == 100
    assert "how" not in run([101])               # hali ochiq
    assert cl.get("/api/signals/99999").status_code == 404
