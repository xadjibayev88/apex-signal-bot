"""Binance ulash: har bir xatoga aniq sabab, kalit hech qayerda ko'rinmaydi (egasi 2026-12-23: «uni yaxshilab tekshir»)."""
import pytest
from fastapi.testclient import TestClient

K, S = "aB3" + "k" * 58 + "9xQ", "s" * 64
OK = {"enableReading": True, "enableFutures": True, "enableWithdrawals": False, "ipRestrict": False}


@pytest.fixture()
def env(tmp_path, monkeypatch):
    import sys
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 't.db'}")
    monkeypatch.setenv("SECRET_KEY", "test-secret")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    for m in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
        del sys.modules[m]
    from app import main
    from app.binance import ExchangeError

    class X:
        perm, bal, err, seen = dict(OK), 12.5, {}, []

        def __init__(self, key, secret, testnet=False):
            X.seen.append((key, secret, testnet))

        def _go(self, step):
            if step in X.err:
                raise ExchangeError(*X.err[step])

        def sync_time(self): self._go("time")
        def restrictions(self): self._go("perm"); return X.perm
        def balance(self): self._go("bal"); return X.bal
        def summary(self): return {"wallet": X.bal, "available": X.bal, "upnl": 0.0, "other": {}}
        def positions(self): return []
        def hedge_mode(self): return False

    monkeypatch.setattr(main, "Binance", X)
    with TestClient(main.app) as c:
        assert c.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678"}).json()["ok"]
        yield c, main, X


def _add(c, key=K, secret=S, **k):
    return c.post("/api/keys", json={"apiKey": key, "apiSecret": secret, **k})


def _rows(main):
    with main.Session() as s:
        return [(k.key_enc, k.secret_enc, k.key_hint) for k in s.query(main.ApiKey)]


def test_connects_and_never_returns_or_stores_the_key_in_clear(env):
    c, main, X = env
    r = _add(c, key=f" {K[:20]}\n{K[20:]}\u200b", secret=S + " \n")           # nusxalashda ilashgan bo'shliq va ko'rinmas belgi
    assert r.status_code == 200 and r.json() == {"ok": True, "balance": 12.5, "futures": True}
    assert X.seen == [(K, S, False)]
    (key_enc, secret_enc, hint), = _rows(main)
    assert K not in key_enc and S not in secret_enc and hint == "aB3k…k9xQ"
    for path in ("/api/keys", "/api/me", "/api/keys/check", "/api/balance"):
        assert K not in c.get(path).text and S not in c.get(path).text


@pytest.mark.parametrize("err, word", [
    ({"perm": (-2015, "Invalid API-key, IP, or permissions for action.")}, "tanimadi"),
    ({"perm": (-1022, "Signature for this request is not valid.")}, "Secret Key bu API Key'ga mos kelmadi"),
    ({"perm": (-2014, "API-key format invalid.")}, "formati"),
    ({"bal": (-2015, "Invalid API-key, IP, or permissions for action.")}, "Futures hisobi ochilmagan"),
    ({"time": ("NET", "TimeoutError")}, "Binance javob bermadi"),
    ({"perm": (451, "HTTP xato")}, "hududdan"),
])
def test_each_binance_refusal_has_its_own_reason(env, err, word):
    c, main, X = env
    X.err = err
    r = _add(c)
    assert r.status_code == 400 and word in r.json()["message"] and "Invalid" not in r.text
    assert K not in r.text and S not in r.text and _rows(main) == []


def test_key_that_can_withdraw_is_refused(env):
    c, main, X = env
    X.perm = {**OK, "enableWithdrawals": True}
    assert "PUL YECHISH" in _add(c).json()["message"] and _rows(main) == []


def test_key_without_futures_permission_connects_but_says_so(env):
    c, _, X = env
    X.perm = {**OK, "enableFutures": False}
    assert _add(c).json() == {"ok": True, "balance": 12.5, "futures": False}


def test_wrong_paste_is_caught_before_binance_is_asked(env):
    c, main, X = env
    for key, secret, word in ((K, K, "bitta matn"), ("short", S, "formati"), (K, "", "formati"), (K, "kalit—matn" * 7, "formati"),
                              (K, "-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEI\n-----END PRIVATE KEY-----", "System generated")):
        assert word in _add(c, key, secret).json()["message"]
    assert X.seen == [] and _rows(main) == []


def test_same_key_is_not_stored_twice_and_tries_are_limited(env):
    c, main, X = env
    for _ in range(12):
        assert _add(c).status_code == 200
    assert len(_rows(main)) == 1
    assert "10 daqiqadan" in _add(c).json()["message"] and len(X.seen) == 12


def test_guest_cannot_connect(env):
    c, main, X = env
    c.post("/api/auth/logout")
    assert _add(c).status_code == 401 and X.seen == []
