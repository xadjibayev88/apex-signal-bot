import base64
import hashlib
import json
import re
import sys
import threading
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
PIN, NEW = "4829", "7391"


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test")
    monkeypatch.setenv("LOGIN_BOT_TOKEN", "123:ABC")
    monkeypatch.setenv("LOGIN_BOT_USERNAME", "apex_login_bot")
    monkeypatch.delenv("LIVE_TRADING_ENABLED", raising=False)
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import applock, main
    clock = [1_800_000_000]
    monkeypatch.setattr(applock, "_now", lambda: clock[0])
    sent = []
    monkeypatch.setattr(applock.au, "_tg", lambda m, **k: sent.append(k) or {})
    monkeypatch.setattr(applock.au, "send_many", lambda ids, text: sent.append({"alert": text}))
    with TestClient(main.app) as c:
        yield c, main, applock, clock, sent


def _join(c, email="a@b.uz"):
    assert c.post("/api/auth/register", json={"email": email, "password": "parol12345"}).status_code == 200
    return c


def _other(main):
    from fastapi.testclient import TestClient
    c = TestClient(main.app)
    assert c.post("/api/auth/login", json={"email": "a@b.uz", "password": "parol12345"}).status_code == 200
    return c


def _user(applock, **kw):
    with applock.Session() as s:
        u = s.query(applock.User).first()
        for k, v in kw.items():
            setattr(u, k, v)
        s.commit()


def test_pin_rules_and_hash(env):
    c, _, applock, _, _ = env
    assert c.post("/api/pin", json={"pin": PIN}).status_code == 401
    _join(c)
    for bad in ("482915", "123a", "123", "", "４８２９"):
        assert c.post("/api/pin", json={"pin": bad}).status_code == 400, bad
    assert c.post("/api/pin", json={"pin": PIN}).status_code == 200
    assert c.get("/api/me").json()["pin"] == {"set": True, "len": 4, "locked": False, "recovery": "password"}
    with applock.Session() as s:
        h = s.query(applock.UserSecurity).one().pin_hash
    assert h.startswith("scrypt$") and PIN not in h


def test_locked_session_is_closed_by_default(env):
    c, _, _, _, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    assert c.get("/api/keys").status_code == 200
    c.post("/api/pin/lock")
    for m, p in (("GET", "/api/keys"), ("POST", "/api/keys"), ("DELETE", "/api/keys/1"), ("POST", "/api/autotrade"), ("GET", "/api/balance"),
                 ("GET", "/api/wallet"), ("POST", "/api/wallet/withdraw"), ("POST", "/keys"), ("GET", "/keys"), ("POST", "/bots"),
                 ("POST", "/admin/signals"), ("POST", "/api/pin"), ("POST", "/api/bio"), ("GET", "/api/sessions"), ("POST", "/api/sessions/revoke"),
                 ("POST", "/api/auth/telegram"), ("GET", "/api/unknown")):
        r = c.request(m, p, headers={"accept": "application/json"})
        assert r.status_code == 423 and r.json()["locked"], p
    assert c.get("/api/me").json()["pin"]["locked"] and c.get("/health").status_code == 200
    assert c.post("/api/pin/verify", json={"pin": PIN}).status_code == 200
    assert c.get("/api/keys").status_code == 200


def test_attempt_limit_survives_relogin(env):
    c, main, _, clock, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    d = _other(main)
    assert d.get("/api/me").json()["pin"]["locked"]          # yangi kirish qulflangan
    codes = [d.post("/api/pin/verify", json={"pin": "900001"}).status_code for _ in range(5)]
    assert codes == [403] * 4 + [429]
    e = _other(main)                                          # qayta kirish limitni nolga tushirmaydi
    assert e.post("/api/pin/verify", json={"pin": PIN}).status_code == 429
    clock[0] += 301
    r = e.post("/api/pin/verify", json={"pin": "900001"})
    assert r.status_code == 429 and r.json()["wait"] == 900
    clock[0] += 901
    assert e.post("/api/pin/verify", json={"pin": PIN}).status_code == 200


def test_parallel_guesses_do_not_beat_limit(env):
    c, main, applock, _, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    checked = []
    real = applock.check_password
    applock.check_password = lambda a, b: checked.append(1) or real(a, b)
    try:
        ts = [threading.Thread(target=lambda: c.post("/api/pin/verify", json={"pin": "900001"})) for _ in range(20)]
        [t.start() for t in ts]
        [t.join() for t in ts]
    finally:
        applock.check_password = real
    assert len(checked) <= 5


def test_inactivity_locks_and_background_polls_do_not_extend(env):
    c, _, _, clock, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    for _ in range(4):
        clock[0] += 600
        assert c.get("/api/keys").status_code == 200          # faol foydalanish uzaytiradi
    for _ in range(2):
        clock[0] += 500
        c.get("/api/me")
    assert c.get("/api/keys").status_code == 423


def test_change_and_off_need_current(env):
    c, main, _, _, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    d = _other(main)
    d.post("/api/pin/verify", json={"pin": PIN})
    assert c.post("/api/pin", json={"pin": NEW}).status_code == 403
    assert c.post("/api/pin", json={"pin": NEW, "current": PIN}).status_code == 200
    assert c.get("/api/keys").status_code == 200 and d.get("/api/keys").status_code == 423
    assert c.post("/api/pin/off", json={"current": PIN}).status_code == 403
    assert c.post("/api/pin/off", json={"current": NEW}).status_code == 200
    assert d.get("/api/keys").status_code == 200


def test_telegram_reset(env):
    c, _, applock, clock, sent = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    assert c.post("/api/pin/reset").status_code == 409        # Telegram ulanmagan
    _user(applock, telegram_id=77)
    c.post("/api/pin/lock")
    assert c.post("/api/pin/reset").status_code == 200
    assert sent[-1]["chat_id"] == 77
    code = re.search(r"— (\d{6})", sent[-1]["text"]).group(1)
    assert c.post("/api/pin/reset").status_code == 429
    wrong = "000000" if code != "000000" else "000001"
    for _ in range(5):
        assert c.post("/api/pin/reset/confirm", json={"code": wrong, "pin": NEW}).status_code == 403
    assert c.post("/api/pin/reset/confirm", json={"code": code, "pin": NEW}).status_code == 429
    clock[0] += 3601
    assert c.post("/api/pin/reset").status_code == 200
    code = re.search(r"— (\d{6})", sent[-1]["text"]).group(1)
    assert c.post("/api/pin/reset/confirm", json={"code": code, "pin": "111"}).status_code == 400
    assert c.post("/api/pin/reset/confirm", json={"code": code, "pin": NEW}).status_code == 200
    assert c.get("/api/keys").status_code == 200
    c.post("/api/pin/lock")
    assert c.post("/api/pin/reset/confirm", json={"code": code, "pin": PIN}).status_code == 429   # kod bir martalik
    assert c.post("/api/pin/verify", json={"pin": NEW}).status_code == 200


def test_password_reset(env):
    c, _, applock, _, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    c.post("/api/pin/lock")
    assert c.post("/api/pin/reset/confirm", json={"password": "xato", "pin": NEW}).status_code == 403
    assert c.post("/api/pin/reset/confirm", json={"password": "parol12345", "pin": NEW}).status_code == 200
    _user(applock, telegram_id=77)                            # Telegram bor bo'lsa parol yetarli emas
    assert c.post("/api/pin/reset/confirm", json={"password": "parol12345", "pin": PIN}).status_code == 429


def test_sessions_revoke_and_logout(env):
    c, main, _, _, _ = env
    _join(c)
    d, e = _other(main), _other(main)
    rows = c.get("/api/sessions").json()["sessions"]
    assert len(rows) == 3 and sum(r["current"] for r in rows) == 1
    did = next(r["id"] for r in d.get("/api/sessions").json()["sessions"] if r["current"])
    assert c.post("/api/sessions/revoke", json={}).status_code == 400
    assert c.post("/api/sessions/revoke", json={"id": did}).json()["revoked"] == 1
    assert d.get("/api/keys").status_code == 401 and e.get("/api/keys").status_code == 200
    from fastapi.testclient import TestClient
    x = _join(TestClient(main.app), "x@b.uz")                 # begona foydalanuvchi birovning sessiyasini yopolmaydi
    mine = next(r["id"] for r in c.get("/api/sessions").json()["sessions"] if r["current"])
    assert x.post("/api/sessions/revoke", json={"id": mine}).json()["revoked"] == 0
    stolen = dict(e.cookies)
    e.post("/api/auth/logout")
    y = TestClient(main.app, cookies=stolen)
    assert y.get("/api/keys").status_code == 401              # chiqqandan keyin eski cookie nusxasi ishlamaydi
    d2 = _other(main)
    assert c.post("/api/sessions/revoke", json={"others": True}).json()["revoked"] >= 1
    assert d2.get("/api/keys").status_code == 401 and c.get("/api/keys").status_code == 200


def test_cookie_without_sid_is_rejected(env):
    c, main, _, _, _ = env
    _join(c)
    from fastapi.testclient import TestClient
    from itsdangerous import TimestampSigner
    raw = TimestampSigner("test").sign(base64.b64encode(json.dumps({"uid": 1}).encode())).decode()
    assert TestClient(main.app, cookies={"session": raw}).get("/api/keys").status_code == 401


def test_login_limit(env):
    c, _, _, clock, _ = env
    _join(c)
    bad = {"email": "a@b.uz", "password": "x"}
    assert [c.post("/api/auth/login", json=bad).status_code for _ in range(11)] == [401] * 10 + [429]
    assert c.post("/login", data=bad, headers={"accept": "application/json"}).status_code == 400
    assert c.post("/api/auth/login", json={"email": "a@b.uz", "password": "parol12345"}).status_code == 429
    clock[0] += 901
    assert c.post("/api/auth/login", json={"email": "a@b.uz", "password": "parol12345"}).status_code == 200


def test_reset_is_bound_to_session_and_slows_down(env):
    c, main, applock, clock, sent = env
    _join(c)
    _user(applock, telegram_id=77)
    c.post("/api/pin", json={"pin": PIN})
    d = _other(main)
    for gap in (3600, 24 * 3600, 24 * 3600):
        assert c.post("/api/pin/reset").status_code == 200
        for _ in range(5):                                    # begona sessiya kodni «kuydira» olmaydi
            assert d.post("/api/pin/reset/confirm", json={"code": "x", "pin": NEW}).status_code == 429
            assert c.post("/api/pin/reset/confirm", json={"code": "x", "pin": NEW}).status_code == 403
        clock[0] += gap - 1
        assert c.post("/api/pin/reset").status_code == 429
        clock[0] += 1
    assert c.post("/api/pin/reset").status_code == 200
    code = re.search(r"— (\d{6})", sent[-1]["text"]).group(1)
    assert c.post("/api/pin/reset/confirm", json={"code": code, "pin": NEW}).status_code == 200
    assert d.get("/api/keys").status_code == 401              # tiklash boshqa kirishlarni yopadi


def test_reset_falls_back_to_password_when_bot_cannot_write(env, monkeypatch):
    c, _, applock, clock, _ = env
    _join(c)
    _user(applock, telegram_id=77)

    def blocked(*a, **k):
        raise RuntimeError("403")
    monkeypatch.setattr(applock.au, "_tg", blocked)
    c.post("/api/pin", json={"pin": PIN})
    c.post("/api/pin/lock")
    assert c.post("/api/pin/reset").json() == {"ok": True, "password": True}
    assert c.post("/api/pin/reset/confirm", json={"password": "parol12345", "pin": NEW}).status_code == 200
    _user(applock, password_hash="")
    assert "bot" in c.post("/api/pin", json={"pin": PIN, "current": NEW}).json()["warn"]
    clock[0] += 601
    assert c.post("/api/pin/reset").status_code == 502


def test_admin_dashboard_needs_unlock_without_cookie(env, monkeypatch):
    c, main, applock, _, _ = env
    _join(c)
    _user(applock, telegram_id=77)
    from app import dashboard as dash
    monkeypatch.setattr(applock.au, "verify_telegram_webapp", lambda v: {"id": 77})
    monkeypatch.setattr(applock.au, "is_admin_tg", lambda i: True)
    monkeypatch.setattr(dash, "collect_own", lambda: {})
    from fastapi.testclient import TestClient
    x = TestClient(main.app)
    assert x.get("/api/admin/dashboard?only=apex").status_code == 200
    c.post("/api/pin", json={"pin": PIN})
    assert x.get("/api/admin/dashboard?only=apex").status_code == 423


def test_locked_page_opens_the_pin_screen_not_raw_json(env):
    """Egasi 2026-12-23: botdagi «Dashboard» qulf paytida xom JSON ko'rsatgan. Sahifa PIN ekraniga boradi, API esa yopiq qoladi."""
    c, *_ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    c.post("/api/pin/lock")
    page = {"accept": "text/html,application/xhtml+xml,*/*;q=0.8", "sec-fetch-dest": "document"}
    r = c.get("/admin/dashboard?only=apex", headers=page, follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"] == "/?next=%2Fadmin%2Fdashboard%3Fonly%3Dapex"
    assert r.headers["cache-control"] == "no-store"
    old = c.get("/keys", headers={"accept": "text/html"}, follow_redirects=False)        # Sec-Fetch yubormaydigan eski brauzer
    assert old.status_code == 302 and old.headers["location"] == "/?next=%2Fkeys"
    for m, p, h in (("GET", "/api/keys", page), ("GET", "/api/admin/dashboard", page), ("POST", "/keys", page),
                    ("GET", "/keys", {**page, "sec-fetch-dest": "empty"}), ("GET", "/keys", {"accept": "application/json"})):
        assert c.request(m, p, headers=h, follow_redirects=False).status_code == 423, p
    assert c.post("/api/pin/verify", json={"pin": PIN}).status_code == 200
    assert c.get("/admin/dashboard?only=apex", headers=page, follow_redirects=False).status_code == 200


def test_live_flag_is_reported(env):
    c, *_ = env
    _join(c)
    assert c.get("/api/autotrade").json() == {"bot": None, "live": False}


def test_passkey(env):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    c, _, _, clock, _ = env
    _join(c)
    b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")  # noqa: E731
    key = ec.generate_private_key(ec.SECP256R1())
    spki = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    cid = b64(b"c" * 20)

    def client(kind, origin="http://testserver", ch=None):
        ch = ch or c.post("/api/bio/challenge").json()["challenge"]
        return json.dumps({"type": kind, "challenge": ch, "origin": origin}).encode()

    def assertion(cd, flags=0x05, rp=b"testserver", k=key):
        data = hashlib.sha256(rp).digest() + bytes([flags]) + b"\0\0\0\1"
        sig = k.sign(data + hashlib.sha256(cd).digest(), ec.ECDSA(hashes.SHA256()))
        return {"id": cid, "client": b64(cd), "data": b64(data), "sig": b64(sig)}

    add = {"id": cid, "key": b64(spki)}
    assert c.post("/api/bio", json={**add, "client": b64(client("webauthn.create"))}).status_code == 409   # PIN yo'q
    c.post("/api/pin", json={"pin": PIN})
    assert c.post("/api/bio", json={**add, "client": b64(client("webauthn.create"))}).status_code == 403   # PIN shart
    add["current"] = PIN
    assert c.post("/api/bio", json={**add, "client": b64(client("webauthn.create", "https://evil.uz"))}).status_code == 400
    assert c.post("/api/bio", json={**add, "client": b64(client("webauthn.create"))}).status_code == 200
    c.post("/api/pin/lock")
    bad = ec.generate_private_key(ec.SECP256R1())
    for a in (assertion(client("webauthn.get"), k=bad), assertion(client("webauthn.get"), flags=0x01), assertion(client("webauthn.get"), rp=b"evil"),
              assertion(client("webauthn.get", "https://evil.uz")), assertion(client("webauthn.get", ch="x")), {}):
        assert c.post("/api/bio/verify", json=a).status_code == 403
    late = assertion(client("webauthn.get"))
    clock[0] += 121
    assert c.post("/api/bio/verify", json=late).status_code == 403
    good = assertion(client("webauthn.get"))
    assert c.post("/api/bio/verify", json=good).status_code == 200
    assert c.get("/api/keys").status_code == 200
    c.post("/api/pin/lock")
    assert c.post("/api/bio/verify", json=good).status_code == 403   # qayta ishlatib bo'lmaydi
    c.post("/api/pin/verify", json={"pin": PIN})
    assert c.post("/api/pin", json={"pin": NEW, "current": PIN}).status_code == 200
    c.post("/api/pin/lock")
    assert c.post("/api/bio/verify", json=assertion(client("webauthn.get"))).status_code == 403   # PIN almashsa kalit ham ketadi


def test_telegram_biometrics(env):
    c, main, applock, _, _ = env
    _join(c)
    assert c.post("/api/bio/tg", json={"current": PIN}).status_code == 409
    c.post("/api/pin", json={"pin": PIN})
    assert c.post("/api/bio/tg", json={"current": "9000"}).status_code == 403
    r = c.post("/api/bio/tg", json={"current": PIN}).json()
    with main.Session() as s:
        assert r["token"] not in s.query(applock.UserPasskey).one().public_key     # serverda faqat xesh
    c.post("/api/pin/lock")
    for bad in ({}, {"token": ""}, {"token": "x"}, {"token": None}):
        assert c.post("/api/bio/verify", json={"id": r["id"], **bad}).status_code == 403
    assert c.get("/api/keys").status_code == 423
    assert c.post("/api/bio/verify", json={"id": r["id"], "token": r["token"]}).status_code == 200
    assert c.get("/api/keys").status_code == 200
    c.post("/api/pin", json={"pin": NEW, "current": PIN})                         # PIN almashsa, eski token ishlamaydi
    c.post("/api/pin/lock")
    assert c.post("/api/bio/verify", json={"id": r["id"], "token": r["token"]}).status_code == 403


def test_old_six_digit_pin_still_opens_and_upgrades(env):
    c, main, applock, _, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    with main.Session() as s:
        s.query(applock.UserSecurity).update({"pin_hash": applock.hash_password(applock._pepper("482915")), "pin_len": 6})
        s.commit()
    c.post("/api/pin/lock")
    assert c.get("/api/me").json()["pin"]["len"] == 6
    assert c.post("/api/pin/verify", json={"pin": "482915"}).status_code == 200
    assert c.post("/api/pin", json={"pin": NEW, "current": "482915"}).status_code == 200
    assert c.get("/api/me").json()["pin"]["len"] == 4


def test_owner_unlock_does_not_forgive_foreign_guesses(env):
    c, main, applock, clock, _ = env
    _join(c)
    c.post("/api/pin", json={"pin": PIN})
    d = _other(main)
    assert [d.post("/api/pin/verify", json={"pin": "9000"}).status_code for _ in range(4)] == [403] * 4
    assert c.post("/api/pin/verify", json={"pin": PIN}).status_code == 200          # egasi ochdi
    assert d.post("/api/pin/verify", json={"pin": "9000"}).status_code == 429       # begona hisob davom etadi
    for wait in (301, 901, 3601):
        clock[0] += wait
        d.post("/api/pin/verify", json={"pin": "9000"})
    assert not d.get("/api/me").json().get("user")                                  # taxmin qilgan kirish yopildi
    clock[0] += 25 * 3600                                                          # bir sutka xatosiz — hisob nolga tushadi
    e = _other(main)
    assert "4 ta" in e.post("/api/pin/verify", json={"pin": "9000"}).json()["message"]


def test_easy_pin_allowed_and_revoke_drops_foreign_biometrics(env):
    c, main, applock, _, _ = env
    _join(c)
    assert c.post("/api/pin", json={"pin": "1111"}).status_code == 200
    c.post("/api/pin", json={"pin": PIN, "current": "1111"})
    a, b = (c.post("/api/bio/tg", json={"current": PIN}).json()["id"] for _ in range(2))
    c.post("/api/sessions/revoke", json={"others": True, "keep": b})
    with main.Session() as s:
        assert [k.cred_id for k in s.query(applock.UserPasskey)] == [b] and a != b
