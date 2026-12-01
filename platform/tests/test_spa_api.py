import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/s.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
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
    assert me["user"] is None and me["billing"]["plans"][0]["usd"] == 9 and "card" in me["billing"]["providers"]
    assert me["auth"]["telegramBot"] == "apex_bot"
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
        def withdrawals_enabled(self): return False
    monkeypatch.setattr(main, "Binance", FakeX)
    assert cl.get("/api/autotrade").json() == {"bot": None}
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
        def withdrawals_enabled(self): return False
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
