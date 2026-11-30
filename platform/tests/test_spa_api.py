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
    assert me["user"] is None and me["billing"]["plans"][0]["usd"] == 19 and "card" in me["billing"]["providers"]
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
