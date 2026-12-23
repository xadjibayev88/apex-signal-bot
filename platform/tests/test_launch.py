"""Xalqaro beta (2026-12-23): real buyurtma qulfi, mamlakat roziligi, limitlar, hisob himoyasi, zaxira nusxa, ochiq sahifalar."""
import json
import os
import sys
import urllib.parse

import pytest
from test_auth import TOKEN, _widget, env  # noqa: F401


def _init(uid, first="Ali", lang="en"):
    import hashlib
    import hmac
    import time
    d = {"user": json.dumps({"id": uid, "first_name": first, "language_code": lang}), "auth_date": str(int(time.time()))}
    secret = hmac.new(b"WebAppData", TOKEN.encode(), hashlib.sha256).digest()
    d["hash"] = hmac.new(secret, "\n".join(f"{k}={d[k]}" for k in sorted(d)).encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(d)


def _login(c, uid, **kw):
    r = c.post("/api/auth/telegram", json={"initData": _init(uid, **kw)})
    assert r.status_code == 200, r.text


# ---------- real savdo qulfi ----------
def test_demo_mode_blocks_every_mainnet_write(env, monkeypatch):  # noqa: F811
    from app import binance as B
    monkeypatch.setenv("TRADING_MODE", "demo")

    def boom(*a, **k):
        raise AssertionError("tarmoqqa chiqmasligi kerak")
    monkeypatch.setattr(B.requests if hasattr(B, "requests") else B.urllib.request, "request" if hasattr(B, "requests") else "urlopen", boom)
    x = B.Binance("k" * 64, "s" * 64)
    for m, p in (("POST", "/fapi/v1/order"), ("DELETE", "/fapi/v1/order"), ("POST", "/fapi/v1/leverage"), ("PUT", "/fapi/v1/order")):
        with pytest.raises(B.ExchangeError) as e:
            x._request(m, p, signed=True)
        assert "virtual rejim" in str(e.value)


def test_live_needs_country_and_terms(env, monkeypatch):  # noqa: F811
    c, _, main = env
    from app import compliance as C
    monkeypatch.setenv("LIVE_CONSENT_REQUIRED", "1")
    assert c.get("/api/consent").status_code == 401
    _login(c, 501)
    uid = c.get("/api/me").json()["user"]["id"]
    with main.Session() as s:
        assert C.refusal(s, uid)
    ok = {"country": "de", "accept": True, "version": C.TERMS_VERSION}
    for bad in ({**ok, "country": "deu"}, {**ok, "accept": "yes"}, {**ok, "version": "old"}):
        assert c.post("/api/consent", json=bad).status_code == 400
    assert c.post("/api/consent", json=ok).json()["eligible"] is False          # ro'yxat bo'sh: hech kimga ochiq emas
    monkeypatch.setenv("LIVE_COUNTRIES", "DE,US")
    assert c.get("/api/consent").json()["eligible"] is True
    assert c.get("/api/consent").json()["live"] is False                        # LIVE_TRADING_ENABLED alohida
    assert c.post("/api/consent", json={**ok, "country": "US"}).json()["eligible"] is False      # taqiq ro'yxati ustun


# ---------- hisoblar bir-biridan ajratilgan ----------
def test_second_telegram_account_switches_session(env):  # noqa: F811
    c, _, _ = env
    _login(c, 601, first="Birinchi")
    a = c.get("/api/me").json()
    assert a["telegram"]["id"] == 601
    _login(c, 602, first="Ikkinchi")
    b = c.get("/api/me").json()
    assert b["telegram"]["id"] == 602 and b["user"]["id"] != a["user"]["id"]


def test_admin_email_by_password_is_not_admin(env, monkeypatch):  # noqa: F811
    c, _, main = env
    _login(c, 700)                                             # birinchi foydalanuvchi (admin)
    monkeypatch.setattr(main, "ADMIN_EMAILS", {"boss@x.uz", "ega@x.uz"})
    with main.Session() as s:
        assert main._new_user(s, "boss@x.uz", "Begona").is_admin is False
        s.rollback()
    with main.Session() as s:
        assert main._new_user(s, "ega@x.uz", "Egasi", verified=True).is_admin is True
        s.rollback()


def test_google_owner_takes_back_preregistered_account(env):  # noqa: F811
    c, _, main = env
    _login(c, 710)
    c.post("/api/auth/logout")
    from app.security import hash_password
    with main.Session() as s:
        u = main._new_user(s, "victim@x.uz", "Begona", password_hash=hash_password("begona-parol"), telegram_id=999)
        s.commit()
        uid = u.id
        s.add(main.UserSession(user_id=uid, sid="old", device="x") if hasattr(main.UserSession, "device") else main.UserSession(user_id=uid, sid="old"))
        s.commit()
        got = main._social_user(s, google={"sub": "g1", "email": "victim@x.uz", "name": "Egasi", "picture": ""})
        s.commit()
        assert got.id == uid and got.password_hash == "" and got.telegram_id is None
        assert all(x.revoked for x in s.query(main.UserSession).filter_by(user_id=uid))


# ---------- limitlar va sarlavhalar ----------
def test_rate_limit_ignores_forged_forwarded_for(env):  # noqa: F811
    c, _, _ = env
    codes = [c.get("/api/auth/email", params={"email": "a@b.uz"}, headers={"X-Forwarded-For": f"9.9.9.{i}"}).status_code for i in range(61)]
    assert codes[:60] == [200] * 60 and codes[60] == 429
    r = c.get("/api/auth/email", params={"email": "a@b.uz"})
    assert int(r.headers["retry-after"]) > 0
    assert c.get("/api/auth/email", params={"email": "a@b.uz"}, headers={"X-Real-IP": "8.8.8.8"}).status_code == 200


def test_security_headers_allow_only_telegram_frames(env):  # noqa: F811
    c, _, _ = env
    h = c.get("/health").headers
    assert h["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'self' https://web.telegram.org" in h["content-security-policy"]


# ---------- kuzatuv ----------
def test_ready_and_error_scrubbing(env):  # noqa: F811
    c, _, _ = env
    from app import monitor as mo
    assert c.get("/health/ready").json() == {"ok": True, "db": True}
    dirty = "signature=abcdef123 token 1234567890:AAabcdefghijklmnopqrstuvwxyz0123456 postgresql://u:parol@h/db ali@x.uz " + "A1" * 32
    clean = mo.scrub(dirty)
    for bad in ("abcdef123", "AAabcdef", "parol", "ali@x.uz", "A1A1A1"):
        assert bad not in clean
    assert mo.should_send("k", "t", 2, now=1e6) and not mo.should_send("k", "t", 2, now=1e6 + 10)
    assert mo.should_send("k2", "t", 2, now=1e6) and not mo.should_send("k3", "t", 2, now=1e6)
    assert c.post("/api/client-error", json={"message": "x is not a function"}).json() == {"ok": True}


# ---------- zaxira nusxa ----------
def _roundtrip(target_url, main):
    from cryptography.fernet import Fernet
    from sqlalchemy import create_engine, func, select

    from app import backup as bk
    from app.db import User
    key = Fernet.generate_key().decode()
    blob = bk.seal(bk.dump(), key)
    assert b"users" not in blob
    with pytest.raises(ValueError):
        bk.unseal(blob, Fernet.generate_key().decode())
    data = bk.unseal(blob, key)
    e = create_engine(target_url)
    bk.restore(data, e)
    with e.connect() as con, main.Session() as s:
        assert con.scalar(select(func.count()).select_from(User)) == s.query(User).count() > 0
        assert con.scalar(select(User.created).limit(1)) is not None
    with pytest.raises(ValueError, match="bo'sh emas"):
        bk.restore(data, e)
    return e


def test_backup_roundtrip_sqlite(env, tmp_path):  # noqa: F811
    c, _, main = env
    _login(c, 801)
    _roundtrip(f"sqlite:///{tmp_path}/restored.db", main).dispose()


@pytest.mark.skipif(not os.environ.get("TEST_PG_URL"), reason="TEST_PG_URL yo'q")
def test_backup_restores_into_postgres(env):  # noqa: F811
    c, _, main = env
    _login(c, 802)
    e = _roundtrip(os.environ["TEST_PG_URL"], main)
    from app import backup as bk
    from app.db import User
    with e.begin() as con:                                     # id hisoblagichi tiklangan: yangi qator to'qnashmaydi
        con.execute(User.__table__.insert().values(email="new@x.uz", password_hash="", name="n"))
    assert bk.counts(json.loads(__import__("gzip").decompress(bk.dump(e)), object_hook=bk._unpack))["users"] >= 2


def test_backup_run_sends_only_sealed_file(env, monkeypatch):  # noqa: F811
    c, _, _ = env
    _login(c, 803)
    from cryptography.fernet import Fernet

    from app import backup as bk
    monkeypatch.setenv("BACKUP_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("BACKUP_CHAT_ID", "1")
    sent = []
    assert bk.due()
    bk.run_once(send=lambda *a, **k: sent.append((a, k)))
    assert sent[0][0][3].startswith(b"gAAAA") and not bk.due()


# ---------- ochiq sahifalar, havolalar, til ----------
def test_public_pages_and_launch_links(env, monkeypatch):  # noqa: F811
    c, auth, _ = env
    en = c.get("/welcome").text
    assert '<html lang="en">' in en and 'href="/open"' in en and "?start=support" in en
    assert '<html lang="uz">' in c.get("/welcome?lang=uz").text and '<html lang="ru">' in c.get("/welcome?lang=ru").text
    assert '<html lang="en">' in c.get("/welcome?lang=xx").text
    for d in ("privacy", "terms", "risk"):
        t = c.get(f"/legal/{d}").text
        assert "Draft for legal review" in t and "noindex" in t
    assert c.get("/legal/../main").status_code == 404
    loc = lambda p: c.get("/open", params={"page": p}, follow_redirects=False).headers["location"]  # noqa: E731
    assert loc("stats") == "https://t.me/apex_login_bot?start=stats" and loc("https://evil") == "https://t.me/apex_login_bot?start=app"
    monkeypatch.setattr(auth, "HAS_MAIN_APP", True)
    assert loc("stats") == "https://t.me/apex_login_bot?startapp=stats" and loc("") == "https://t.me/apex_login_bot?startapp"


def test_public_pages_open_under_pin_lock(env):  # noqa: F811
    from app import applock
    for p in ("/welcome", "/open", "/legal/privacy", "/health/ready", "/api/client-error"):
        assert applock._is_open(p), p


def test_bot_speaks_users_language(env, monkeypatch):  # noqa: F811
    c, auth, _ = env
    sent = []
    upd = lambda lang: {"message": {"chat": {"id": 901, "type": "private"}, "text": "/start", "from": {"id": 901, "first_name": "A", "language_code": lang}}}  # noqa: E731
    auth.handle_update(upd("en"), send=lambda m, **p: sent.append(p))
    auth.handle_update(upd("uz"), send=lambda m, **p: sent.append(p))
    half = len(sent) // 2
    assert sent[0]["text"] != sent[half]["text"] and "Salom" not in sent[0]["text"]
    _login(c, 901, lang="ru")
    assert auth.langs_of([901]) == {901: "ru"}
    assert c.post("/api/me/lang", json={"lang": "uz"}).json() == {"ok": True} and auth.langs_of([901]) == {901: "uz"}
    assert c.post("/api/me/lang", json={"lang": "zz"}).status_code == 400
    prof = auth.bot_profile()
    assert {p.get("language_code") for _, p in prof if _ == "setMyDescription"} == {None, "uz", "ru"}
    for m, p in prof:                                          # Telegram chegaralari
        assert len(p.get("short_description", "")) <= 120 and len(p.get("description", "")) <= 512


def test_me_reports_virtual_mode_and_deposit_switch(env, monkeypatch):  # noqa: F811
    c, _, _ = env
    assert c.get("/api/me").json()["mode"] == "virtual"
    _login(c, 950)
    assert c.get("/api/wallet").json()["deposits"] is True
    monkeypatch.setenv("WALLET_DEPOSITS_ENABLED", "0")
    assert c.get("/api/wallet").json()["deposits"] is False


def test_keys_refused_without_persistent_encryption(monkeypatch):
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
    from app import security
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")
    monkeypatch.delenv("SECRET_KEY", raising=False)
    monkeypatch.delenv("ENCRYPTION_KEY", raising=False)
    assert security.keys_persistent() is False
    monkeypatch.setenv("SECRET_KEY", "x")
    assert security.keys_persistent() is True
