import base64
import io
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/d.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-0123456789")
    monkeypatch.delenv("DASH_SIGN_KEY", raising=False)
    monkeypatch.setenv("LOGIN_BOT_TOKEN", "123:abc")
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", "777")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import dashboard, main
    dashboard._seen.clear()
    monkeypatch.setattr(dashboard, "PEERS", {"voila": "", "gotopic": ""})  # testda tashqi so'rov yo'q
    with TestClient(main.app) as cl:
        yield cl, main, dashboard


def test_ping_counts_online_and_sources(c):
    cl, main, dash = c
    assert cl.post("/api/ping", json={"device": "bad"}).json()["ok"] is False
    assert cl.post("/api/ping", json={"device": "a" * 32, "src": "tg"}).json()["ok"] is True
    assert cl.post("/api/ping", json={"device": "b" * 32, "src": "app"}).json()["ok"] is True
    own = dash.collect_own()
    assert own["online"] == 2 and own["visitorsToday"] == 2
    assert own["bySrc"] == {"web": 0, "app": 1, "tg": 1}
    assert len(own["visitors14"]) == 14 and own["visitors14"][-1] == 2


def test_providers_recent_and_admin_only(c):
    cl, main, dash = c
    # birinchi ro'yxatdan o'tgan — admin
    assert cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678", "name": "Ali Valiyev"}).json()["ok"]
    with main.Session() as s:
        s.add(main.User(email="g@x.uz", name="Gulnora", google_sub="gs1"))
        s.add(main.User(email="tg_5@telegram", name="Tolib", telegram_id=5))
        s.commit()
    own = dash.collect_own()
    assert own["users"] == 3 and own["newToday"] == 3
    assert own["providers"] == {"email": 1, "google": 1, "telegram": 1}
    assert {r["name"] for r in own["recent"]} == {"Ali", "Gulnora", "Tolib"}
    assert "@" not in json.dumps(own["recent"])
    data = cl.get("/api/admin/dashboard").json()
    assert data["apex"]["users"] == 3 and data["voila"] is None and data["gotopic"] is None
    assert cl.get("/admin/dashboard").status_code == 200
    cl.post("/api/auth/logout")
    assert cl.get("/api/admin/dashboard").status_code == 403


def test_fetch_peer_signs_request(c):
    _, _, dash = c
    from cryptography.hazmat.primitives import serialization as S
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    k = Ed25519PrivateKey.generate()
    key_b64 = base64.b64encode(k.private_bytes(S.Encoding.Raw, S.PrivateFormat.Raw, S.NoEncryption())).decode()
    seen = {}

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def opener(req, timeout):
        seen["h"] = req.get_header("X-apex-dash")
        return Resp(json.dumps({"users": 7, "app": "Voilà!"}).encode())

    got = dash.fetch_peer("https://voila.example/api/stats/peer", key_b64, opener=opener)
    assert got["users"] == 7
    ts, sig = seen["h"].split(".", 1)
    k.public_key().verify(base64.b64decode(sig), f"{ts}:/api/stats/peer".encode())  # xato bo'lsa — istisno
    assert dash.fetch_peer("https://voila.example/api/stats/peer", "", opener=opener) is None


def test_key_derived_from_secret_and_public_endpoint(c):
    cl, _, dash = c
    pub = cl.get("/api/dash-key").json()["ed25519"]
    assert len(base64.b64decode(pub)) == 32 and pub == dash.public_key_b64()
    assert len(base64.b64decode(dash.sign_key_b64())) == 32


def _init_data(uid: int, token: str = "123:abc") -> str:
    import hashlib
    import hmac
    import time
    import urllib.parse
    pairs = {"auth_date": str(int(time.time())), "user": json.dumps({"id": uid, "first_name": "Admin"})}
    check = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    pairs["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(pairs)


def test_telegram_mini_app_admin_access(c):
    cl, main, dash = c
    assert cl.get("/admin/dashboard").status_code == 200          # sahifa ochiq, ma'lumot yo'q
    assert cl.get("/api/admin/dashboard").status_code == 403       # sessiya ham, initData ham yo'q
    assert cl.get("/api/admin/dashboard", headers={"x-tg-init": _init_data(555)}).status_code == 403   # admin emas
    assert cl.get("/api/admin/dashboard", headers={"x-tg-init": _init_data(777, "9:bad")}).status_code == 403  # soxta imzo
    r = cl.get("/api/admin/dashboard?only=apex", headers={"x-tg-init": _init_data(777)})
    assert r.status_code == 200 and set(r.json()) == {"at", "apex"}


def test_bot_dashboard_command_only_for_admin(c):
    _, main, _ = c
    from app import auth as au
    au.PUBLIC_URL = "https://apex.example"
    sent = []
    send = lambda method, **kw: sent.append(kw)  # noqa: E731
    au.handle_update({"message": {"text": "/dashboard", "chat": {"id": 555}, "from": {"id": 555}}}, send=send)
    assert sent == []
    au.handle_update({"message": {"text": "/dashboard", "chat": {"id": 777}, "from": {"id": 777}}}, send=send)
    btn = sent[0]["reply_markup"]["inline_keyboard"][0][0]
    assert btn["web_app"]["url"] == "https://apex.example/admin/dashboard?only=apex"


def test_start_shows_dashboard_button_only_to_admin(c):
    _, main, _ = c
    from app import auth as au
    au.PUBLIC_URL = "https://apex.example"
    sent = []
    send = lambda method, **kw: sent.append(kw)  # noqa: E731
    au.handle_update({"message": {"text": "/start", "chat": {"id": 555}, "from": {"id": 555, "first_name": "A"}}}, send=send)
    au.handle_update({"message": {"text": "/start", "chat": {"id": 777}, "from": {"id": 777, "first_name": "B"}}}, send=send)
    # Pastki menyu (2026-12-19): «📈 Dashboard» faqat admin menyusida, bosilganda panel Mini App bo'lib ochiladi.
    texts = lambda kb: [b["text"] for row in kb["keyboard"] for b in row]  # noqa: E731
    assert au.MENU["dash"] not in texts(sent[0]["reply_markup"])
    assert au.MENU["dash"] in texts(sent[1]["reply_markup"])
    sent.clear()
    au.handle_update({"message": {"text": au.MENU["dash"], "chat": {"id": 777}, "from": {"id": 777}}}, send=send)
    assert sent[-1]["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"] == "https://apex.example/admin/dashboard?only=apex"
