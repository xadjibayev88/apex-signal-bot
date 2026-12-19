import base64
import hashlib
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\nfake").decode()


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/b.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test")
    monkeypatch.setenv("PAY_CRYPTO_ONLY", "0")
    monkeypatch.setenv("APEX_FREE_ALL", "0")  # pullik tartib kodi saqlangan — shu yerda sinaladi  # eski usullar kodi hali bor — shu yerda sinaladi
    monkeypatch.setenv("PAYME_MERCHANT_ID", "m1")
    monkeypatch.setenv("PAYME_KEY", "pk")
    monkeypatch.setenv("CLICK_SERVICE_ID", "11")
    monkeypatch.setenv("CLICK_MERCHANT_ID", "22")
    monkeypatch.setenv("CLICK_SECRET_KEY", "ck")
    monkeypatch.setenv("PAY_CARD_NUMBER", "8600 0000 0000 0000")
    monkeypatch.setenv("USD_RATE", "12800")
    monkeypatch.setenv("PAYNET_SERVICE_ID", "555")
    monkeypatch.setenv("PAYNET_USERNAME", "apex")
    monkeypatch.setenv("PAYNET_PASSWORD", "secret-pw")
    monkeypatch.setenv("PAYNET_SKIP_IP", "1")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from app import engine, main

    class FakePublic:
        def mark_price(self, sym):
            return 100.0

        def tickers_24h(self):
            return []

    monkeypatch.setattr(engine, "public", FakePublic())
    from fastapi.testclient import TestClient
    with TestClient(main.app) as c:
        yield c, main


def signup(c, email):
    c.post("/signup", data={"email": email, "password": "parol12345", "agree": "1"})


def test_prices_and_page(env):
    c, main = env
    from app import billing as bl
    assert [bl.price_usd(p) for p in ("month", "quarter", "year")] == [9, 24, 79]
    assert bl.price_uzs("month") == 115_000
    r = c.get("/premium")
    assert r.status_code == 200 and "$9" in r.text and "$24" in r.text and "$79" in r.text


def test_premium_signal_locked_for_free_user(env):
    c, main = env
    signup(c, "admin@x.uz")
    c.post("/admin/signals", data={"symbol": "BTC", "side": "LONG", "targets": "110", "stop": "95", "premium": "1"})
    c.post("/admin/signals", data={"symbol": "ETH", "side": "LONG", "targets": "110", "stop": "95"})
    c.post("/logout")
    signup(c, "free@x.uz")
    t = c.get("/signals").text
    assert "ETHUSDT" in t or "ETH" in t
    assert "Juftlik, kirish, stop va targetlar faqat Premium" in t
    assert "BTC<span" not in t  # premium juftlik ochilmaydi


def test_card_receipt_approve_grants_premium(env):
    c, main = env
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "u@x.uz")
    r = c.post("/premium/card", data={"plan": "month", "kind": "card"},
               files={"receipt": ("chek.png", base64.b64decode(PNG.split(",")[1]), "image/png")}, follow_redirects=False)
    assert r.status_code == 303
    with main.Session() as s:
        o = s.query(main.Order).one()
        assert o.status == "review" and o.amount_usd == 9
    c.post("/logout")
    c.post("/login", data={"email": "admin@x.uz", "password": "parol12345"})
    assert "Tekshiriladigan cheklar" in c.get("/admin").text
    assert c.get(f"/admin/receipts/{o.id}").status_code == 200
    c.post(f"/admin/orders/{o.id}/approve")
    from app import billing as bl
    with main.Session() as s:
        u = s.query(main.User).filter_by(email="u@x.uz").one()
        assert bl.is_premium(s, u)
        assert s.get(main.Order, o.id).status == "paid"


def test_payme_flow(env):
    c, main = env
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "p@x.uz")
    r = c.post("/premium/order", data={"plan": "quarter", "provider": "payme"}, follow_redirects=False)
    assert r.headers["location"].startswith("https://checkout.paycom.uz/")
    auth = {"Authorization": "Basic " + base64.b64encode(b"Paycom:pk").decode()}
    call = lambda method, params: c.post("/api/billing/payme", json={"id": 1, "method": method, "params": params}, headers=auth).json()
    assert c.post("/api/billing/payme", json={"id": 1, "method": "CheckPerformTransaction", "params": {}}).json()["error"]["code"] == -32504
    amount = 24 * 12800 // 1000 * 1000 * 100
    assert call("CheckPerformTransaction", {"amount": 1, "account": {"order_id": "1"}})["error"]["code"] == -31001
    assert call("CheckPerformTransaction", {"amount": amount, "account": {"order_id": "1"}})["result"]["allow"]
    assert call("CreateTransaction", {"id": "abc", "time": int(__import__("time").time() * 1000), "amount": amount, "account": {"order_id": "1"}})["result"]["state"] == 1
    assert call("PerformTransaction", {"id": "abc"})["result"]["state"] == 2
    assert call("PerformTransaction", {"id": "abc"})["result"]["state"] == 2  # idempotent
    assert call("CancelTransaction", {"id": "abc", "reason": 5})["error"]["code"] == -31007
    from app import billing as bl
    with main.Session() as s:
        u = s.query(main.User).filter_by(email="p@x.uz").one()
        assert bl.active_plan(s, u)["plan"] == "quarter"


def test_click_flow_and_bad_sign(env):
    c, main = env
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "k@x.uz")
    c.post("/premium/order", data={"plan": "year", "provider": "click"}, follow_redirects=False)
    amt = str(79 * 12800 // 1000 * 1000)
    base = {"click_trans_id": "77", "service_id": "11", "merchant_trans_id": "1", "amount": amt, "action": "0", "sign_time": "t"}
    bad = c.post("/api/billing/click/prepare", data={**base, "sign_string": "x"}).json()
    assert bad["error"] == -1
    sign = hashlib.md5(f"7711ck1{amt}0t".encode()).hexdigest()
    r = c.post("/api/billing/click/prepare", data={**base, "sign_string": sign}).json()
    assert r["error"] == 0 and r["merchant_prepare_id"] == 1
    comp = {**base, "action": "1", "merchant_prepare_id": "1", "error": "0"}
    comp["sign_string"] = hashlib.md5(f"7711ck11{amt}1t".encode()).hexdigest()
    assert c.post("/api/billing/click/complete", data=comp).json()["error"] == 0
    from app import billing as bl
    with main.Session() as s:
        u = s.query(main.User).filter_by(email="k@x.uz").one()
        assert bl.active_plan(s, u)["plan"] == "year"


def test_premium_signal_skips_free_bots(env, monkeypatch):
    c, main = env
    monkeypatch.setenv("PAPER_TRADING", "1")
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "f@x.uz")
    c.post("/bots", data={"name": "B", "mode": "paper"})
    c.post("/logout")
    c.post("/login", data={"email": "admin@x.uz", "password": "parol12345"})
    c.post("/admin/signals", data={"symbol": "BTC", "side": "LONG", "targets": "110", "stop": "95", "premium": "1"})
    with main.Session() as s:
        assert s.query(main.Trade).filter_by(mode="paper").count() == 0


def test_paper_disabled_by_default(env):
    c, main = env
    signup(c, "a@x.uz")
    c.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 100, "stop": 95,
                           "targets": "110", "mode": "paper"})
    with main.Session() as s:
        assert s.query(main.Trade).count() == 0
    assert c.post("/paper/reset").status_code == 404


def test_paynet_flow(env):
    c, main = env
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "n@x.uz")
    r = c.post("/premium/order", data={"plan": "month", "provider": "paynet"}, follow_redirects=False)
    assert r.status_code == 303 and "paid=1" in r.headers["location"]
    page = c.get("/premium?paid=1").text
    assert "Buyurtma raqamini kiriting" in page and 'href="https://app.paynet.uz/"' in page and "apps.apple.com" in page
    auth = {"Authorization": "Basic " + base64.b64encode(b"apex:secret-pw").decode()}
    rpc = lambda m, p: c.post("/api/billing/paynet", json={"jsonrpc": "2.0", "id": 7, "method": m, "params": p}, headers=auth).json()
    assert c.post("/api/billing/paynet", json={"jsonrpc": "2.0", "id": 1, "method": "GetInformation", "params": {}}).status_code == 401
    amount = 9 * 12800 // 1000 * 1000 * 100
    assert rpc("GetInformation", {"serviceId": 999, "fields": {"order_id": "1"}})["error"]["code"] == 305
    assert rpc("GetInformation", {"serviceId": 555, "fields": {"order_id": "99"}})["error"]["code"] == 302
    info = rpc("GetInformation", {"serviceId": 555, "fields": {"order_id": "1"}})
    assert info["result"]["status"] == 0 and info["id"] == 7
    assert rpc("PerformTransaction", {"serviceId": 555, "transactionId": 9001, "amount": 5, "fields": {"order_id": "1"}})["error"]["code"] == 413
    ok = rpc("PerformTransaction", {"serviceId": 555, "transactionId": 9001, "amount": amount, "fields": {"order_id": "1"}})
    assert ok["result"]["providerTrnId"] == 1
    assert rpc("PerformTransaction", {"serviceId": 555, "transactionId": 9001, "amount": amount, "fields": {"order_id": "1"}})["error"]["code"] == 201
    assert rpc("CheckTransaction", {"serviceId": 555, "transactionId": 9001, "timestamp": "x"})["result"]["transactionState"] == 1
    assert rpc("CheckTransaction", {"serviceId": 555, "transactionId": 1234, "timestamp": "x"})["result"]["transactionState"] == 3
    st = rpc("GetStatement", {"serviceId": 555, "dateFrom": "2000-01-01 00:00:00", "dateTo": "2100-01-01 00:00:00"})
    assert st["result"]["statements"][0]["transactionId"] == 9001
    from app import billing as bl
    with main.Session() as s:
        u = s.query(main.User).filter_by(email="n@x.uz").one()
        assert bl.is_premium(s, u)
    assert rpc("CancelTransaction", {"serviceId": 555, "transactionId": 9001, "timestamp": "2026-01-01 00:00:00"})["result"]["transactionState"] == 2
    assert rpc("CancelTransaction", {"serviceId": 555, "transactionId": 9001, "timestamp": "2026-01-01 00:00:00"})["error"]["code"] == 202
    with main.Session() as s:
        u = s.query(main.User).filter_by(email="n@x.uz").one()
        assert not bl.is_premium(s, u)


def test_paynet_ip_allowlist(env, monkeypatch):
    c, main = env
    monkeypatch.setenv("PAYNET_SKIP_IP", "0")
    from app import billing as bl
    assert bl.paynet_ip_ok("213.230.106.115") and not bl.paynet_ip_ok("1.2.3.4")
    r = c.post("/api/billing/paynet", json={"method": "GetInformation"}, headers={"X-Forwarded-For": "1.2.3.4"})
    assert r.status_code == 403


def test_paynet_link_with_merchant(env, monkeypatch):
    c, main = env
    monkeypatch.setenv("PAYNET_MERCHANT_ID", "m42")
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "p@x.uz")
    r = c.post("/premium/order", data={"plan": "month", "provider": "paynet"}, follow_redirects=False)
    assert r.status_code == 303 and "/premium?paid=" in r.headers["location"]
    page = c.get(r.headers["location"].replace("/#/premium", "/premium")).text  # SPA havolasi: klassik sahifada tekshiriladi
    import re as _re
    m = _re.search(r'id="paynet-open" href="([^"]+)"', page)
    assert m and m.group(1).startswith("https://app.paynet.uz/?m=m42&amp;c=") and "&amp;a=" in m.group(1)


def test_visa_uzs_separate_method(env, monkeypatch):
    c, main = env
    monkeypatch.setenv("PAY_VISAUZS_NUMBER", "4111111111111111")
    from app import billing as bl
    assert "visauzs" in bl.providers() and bl.plans_payload()["visauzs"]["number"] == "4111111111111111"
    signup(c, "admin@x.uz")
    c.post("/logout")
    signup(c, "v@x.uz")
    assert "visauzssheet" in c.get("/premium").text
    c.post("/premium/card", data={"plan": "month", "kind": "visauzs"},
           files={"receipt": ("chek.png", base64.b64decode(PNG.split(",")[1]), "image/png")})
    with main.Session() as s:
        o = s.query(main.Order).one()
        assert o.provider == "visauzs" and o.status == "review" and o.amount_uzs == 115_000
    c.post("/logout")
    c.post("/login", data={"email": "admin@x.uz", "password": "parol12345"})
    assert "Visa (so'm)" in c.get("/admin").text or "Visa (so&#39;m)" in c.get("/admin").text
    c.post(f"/admin/orders/{o.id}/approve")
    with main.Session() as s:
        assert bl.is_premium(s, s.query(main.User).filter_by(email="v@x.uz").one())


def test_crypto_only_by_default(env, monkeypatch):
    """Egasi (2026-12-19): ilovada faqat kripto to'lov ko'rinadi."""
    monkeypatch.delenv("PAY_CRYPTO_ONLY", raising=False)
    monkeypatch.setenv("PAY_CARD_NUMBER", "8600123412341234")
    monkeypatch.setenv("PAY_USDT_TRC20", "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E")
    from app import billing as bl
    assert bl.providers() == ["usdt_trc20"]


def test_everything_free_by_default(env, monkeypatch):
    """Egasi (2026-12-19): Premium yo'q — har bir foydalanuvchi hamma narsani ko'radi."""
    monkeypatch.delenv("APEX_FREE_ALL", raising=False)
    from app import billing as bl
    assert bl.is_premium(None, None) is True
