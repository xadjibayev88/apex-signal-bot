import hashlib
import hmac
import json
import sys
import time
import urllib.parse
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
TOKEN = "123:ABC"


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test")
    monkeypatch.setenv("LOGIN_BOT_TOKEN", TOKEN)
    monkeypatch.setenv("LOGIN_BOT_USERNAME", "apex_login_bot")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "cid.apps.googleusercontent.com")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import auth, main
    with TestClient(main.app) as c:
        yield c, auth, main


def _widget(data):
    check = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    data = dict(data)
    data["hash"] = hmac.new(hashlib.sha256(TOKEN.encode()).digest(), check.encode(), hashlib.sha256).hexdigest()
    return data


def test_widget_and_webapp_verify(env):
    _, auth, _ = env
    d = _widget({"id": "42", "first_name": "Ali", "auth_date": str(int(time.time()))})
    assert auth.verify_telegram_widget(d)["id"] == 42
    assert auth.verify_telegram_widget({**d, "id": "43"}) is None
    old = _widget({"id": "42", "auth_date": str(int(time.time()) - 90000)})
    assert auth.verify_telegram_widget(old) is None
    pairs = {"auth_date": str(int(time.time())), "user": json.dumps({"id": 7, "first_name": "Vali"})}
    check = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret = hmac.new(b"WebAppData", TOKEN.encode(), hashlib.sha256).digest()
    pairs["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    init = urllib.parse.urlencode(pairs)
    assert auth.verify_telegram_webapp(init)["id"] == 7
    assert auth.verify_telegram_webapp(init.replace("Vali", "Gani")) is None


def test_bot_login_flow(env):
    c, auth, main = env
    r = c.post("/auth/telegram/start").json()
    assert r["ok"] and r["url"].startswith("https://t.me/apex_login_bot?start=login_")
    code = r["code"]
    assert c.get(f"/auth/telegram/check?code={code}").json()["status"] == "pending"
    sent = []
    auth.handle_update({"message": {"text": f"/start login_{code}", "chat": {"id": 5}, "from": {"id": 5}}},
                       send=lambda m, **k: sent.append((m, k)))
    assert sent[0][1]["reply_markup"]["inline_keyboard"][0][0]["callback_data"] == "tgl:" + code
    auth.handle_update({"callback_query": {"id": "q", "data": "tgl:" + code, "from": {"id": 5, "first_name": "Ali"},
                                           "message": {"chat": {"id": 5}, "message_id": 1}}},
                       send=lambda m, **k: sent.append((m, k)))
    ok = c.get(f"/auth/telegram/check?code={code}").json()
    assert ok["status"] == "ok" and ok["name"] == "Ali"
    assert c.get(f"/auth/telegram/check?code={code}").json()["status"] == "expired"  # kod bir marta
    assert c.get("/dashboard", follow_redirects=False).status_code == 200
    with main.Session() as s:
        u = s.scalar(main.select(main.User).where(main.User.telegram_id == 5))
        assert u and u.tg_notify
    auth.handle_update({"message": {"text": "/stop", "chat": {"id": 5}, "from": {"id": 5}}}, send=lambda m, **k: None)
    with main.Session() as s:
        assert not s.scalar(main.select(main.User).where(main.User.telegram_id == 5)).tg_notify


def test_google(env, monkeypatch):
    c, auth, _ = env
    good = {"aud": auth.GOOGLE_CLIENT_ID, "iss": "https://accounts.google.com", "exp": str(int(time.time()) + 600),
            "email_verified": "true", "email": "Ali@Gmail.com", "sub": "g1", "name": "Ali G"}
    monkeypatch.setattr(auth, "_http_json", lambda *a, **k: good)
    monkeypatch.setattr(auth.verify_google, "__defaults__", (lambda *a, **k: good,))
    r = c.post("/auth/google", json={"credential": "x"}, headers={"Accept": "application/json"}).json()
    assert r["ok"] and r["name"] == "Ali G"
    monkeypatch.setattr(auth.verify_google, "__defaults__", (lambda *a, **k: {**good, "aud": "other"},))
    assert c.post("/auth/google", json={"credential": "x"}).status_code == 400


def test_json_login_and_email_check(env):
    c, _, _ = env
    r = c.post("/signup", data={"email": "a@b.uz", "password": "12345678", "agree": "1", "name": "Ali"},
               headers={"Accept": "application/json"}).json()
    assert r["ok"] and r["redirect"] == "/signals"
    c.post("/logout")
    assert c.get("/api/auth/email?email=a@b.uz").json() == {"valid": True, "exists": True, "name": "Ali"}
    bad = c.post("/login", data={"email": "a@b.uz", "password": "nope"}, headers={"Accept": "application/json"})
    assert bad.status_code == 400 and not bad.json()["ok"]
    assert c.post("/login", data={"email": "a@b.uz", "password": "12345678"},
                  headers={"Accept": "application/json"}).json()["ok"]
    assert "Yana salom" in c.get("/login").text or c.get("/login", follow_redirects=False).status_code == 303


def test_receipt_decision_from_bot(env, monkeypatch):
    c, auth, main = env
    with main.Session() as s:
        admin = main.User(email="a@x.uz", name="Admin", is_admin=True, telegram_id=900)
        buyer = main.User(email="b@x.uz", name="Ali", telegram_id=901)
        s.add_all([admin, buyer])
        s.commit()
        o = main.Order(user_id=buyer.id, plan="month", provider="card", amount_usd=19, amount_uzs=243200, status="review")
        s.add(o)
        s.commit()
        oid = o.id
    monkeypatch.setattr(auth, "send_many", lambda *a, **k: None)
    sent = []
    cb = lambda frm: {"callback_query": {"id": "q", "data": f"ord:a:{oid}", "from": {"id": frm},  # noqa: E731
                                         "message": {"chat": {"id": frm}, "message_id": 3, "caption": "chek"}}}
    auth.handle_update(cb(901), send=lambda m, **k: sent.append((m, k)))
    assert sent[-1][1]["show_alert"] is True          # oddiy foydalanuvchi tasdiqlay olmaydi
    auth.handle_update(cb(900), send=lambda m, **k: sent.append((m, k)))
    assert "Tasdiqlandi" in sent[-1][1]["caption"]
    with main.Session() as s:
        assert s.get(main.Order, oid).status == "paid"
