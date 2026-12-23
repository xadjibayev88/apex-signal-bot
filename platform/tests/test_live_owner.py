"""LIVE_ACCESS=owner: real savdo faqat egasining hisobida (egasi 2026-12-23). Birja soxta: real buyurtma yuborilmaydi."""
from test_control import Desk, act, arm, pos
from test_stage3 import FakeX, c, connect  # noqa: F401


def _setup(cl, main, monkeypatch, owner_tg="111"):
    connect(cl, main, monkeypatch)
    monkeypatch.setattr(main.eng, "Binance", FakeX)
    monkeypatch.setattr(main.eng.public, "mark_price", lambda s: 100.0)
    monkeypatch.setenv("LIVE_TRADING_ENABLED", "1")
    monkeypatch.setenv("LIVE_ACCESS", "owner")
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", owner_tg)
    with main.Session() as s:
        a = s.get(main.User, 1)
        a.telegram_id, a.is_admin = 111, False
        k = s.query(main.ApiKey).one()
        b = main.User(email="b@b.uz", name="B", password_hash="", telegram_id=222)
        s.add(b)
        s.flush()
        k2 = main.ApiKey(user_id=b.id, label="x", key_enc=k.key_enc, secret_enc=k.secret_enc, key_hint="z", testnet=False)
        s.add(k2)
        s.flush()
        s.add(main.Bot(user_id=b.id, name="Avto-savdo", mode="live", active=True, api_key_id=k2.id))
        s.commit()
        return b.id


def _send(main):
    FakeX.calls = []
    with main.Session() as s:
        g = main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[102, 104], stop=97, leverage=5)
        s.add(g)
        s.flush()
        out = main.eng.broadcast_signal(s, g)
        s.commit()
        return out, [t.user_id for t in s.query(main.Trade).filter_by(mode="live", status="open")]


def test_only_owner_account_trades(c, monkeypatch):  # noqa: F811
    cl, main = c
    other = _setup(cl, main, monkeypatch)
    out, users = _send(main)
    assert out["opened"] == 1 and users == [1]
    assert len([x for x in FakeX.calls if x[0] == "market"]) == 1 and ("cond", "STOP_MARKET") in FakeX.calls
    assert any("faqat ilova egasi" in x for x in out["skipped"])
    from app import compliance
    with main.Session() as s:
        assert compliance.live_for(s, 1) and not compliance.live_for(s, other) and not compliance.live_for(s, None)
    assert cl.get("/api/me").json()["mode"] == "live" and cl.get("/api/autotrade").json()["live"] is True
    assert cl.get("/api/wallet").json()["live"] is False


def test_demo_lock_and_missing_owner_stop_everything(c, monkeypatch):  # noqa: F811
    cl, main = c
    _setup(cl, main, monkeypatch, owner_tg="")
    out, users = _send(main)
    assert out["opened"] == 0 and users == [] and not [x for x in FakeX.calls if x[0] == "market"]
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", "111")
    monkeypatch.setenv("TRADING_MODE", "demo")
    assert cl.get("/api/me").json()["mode"] == "virtual"


def test_owner_results_not_shared_with_pool(c, monkeypatch):  # noqa: F811
    cl, main = c
    _setup(cl, main, monkeypatch)
    from app import wallet
    hit = []
    monkeypatch.setattr(wallet, "allocate", lambda s, t: hit.append(t))
    t = type("T", (), {"bot_id": 1, "mode": "live"})()
    wallet._on_closed(None, t)
    assert hit == []
    monkeypatch.setenv("LIVE_ACCESS", "")
    wallet._on_closed(None, t)
    assert hit == [t]


# ------------------------------------------------------------------ ilovadan qo'lda ochish va yopish
class Book(Desk):
    """Ochish buyrug'i pozitsiya hosil qiladigan soxta birja; lost=True — buyruq bajariladi, javob yo'qoladi."""
    lost = False
    dead = False

    def market(self, s, side, qty, reduce_only=False):
        from app.binance import ExchangeError
        if reduce_only:
            return super().market(s, side, qty, reduce_only)
        if Book.dead:
            raise ExchangeError("NET", "TimeoutError")
        Desk.log.append(("market", s, side, float(qty), reduce_only))
        Desk.pos.append(pos(s, str(qty if side == "BUY" else -qty)))
        if Book.lost:
            raise ExchangeError("NET", "TimeoutError")
        return {"avgPrice": "100"}


def _desk(cl, main, monkeypatch, tg="111"):
    connect(cl, main, monkeypatch)
    monkeypatch.setattr(main, "Binance", Book)
    monkeypatch.setattr(main.eng, "_client_for", lambda k: Book())
    monkeypatch.setattr(main.eng.public, "mark_price", lambda s: 100.0)
    monkeypatch.setattr(main.eng.time, "sleep", lambda n: None)
    Desk.reset()
    Book.lost = Book.dead = False
    for k, v in {"LIVE_TRADING_ENABLED": "1", "LIVE_ACCESS": "owner", "ADMIN_TELEGRAM_IDS": tg}.items():
        monkeypatch.setenv(k, v)
    arm(cl, monkeypatch)
    with main.Session() as s:
        u = s.get(main.User, 1)
        u.telegram_id, u.is_admin = 111, False
        s.query(main.Bot).one().active = False                   # avto-savdo pauzada: qo'lda ochish baribir ishlaydi
        g = main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[102, 104], stop=97, leverage=10)
        s.add(g)
        s.commit()
        return g.id


def test_open_and_close_from_app(c, monkeypatch):  # noqa: F811
    cl, main = c
    g = _desk(cl, main, monkeypatch)
    assert act(cl, "open", signal=g, amount=20, leverage=5, pin="0000").status_code == 403 and Desk.log == []
    assert act(cl, "open", signal=g, amount=20, leverage=11).status_code == 400
    assert act(cl, "open", signal=g, amount=0.5, leverage=5).status_code == 400
    assert act(cl, "open", signal=g, amount=5000, leverage=5).status_code == 409 and Desk.log == []
    r = act(cl, "open", signal=g, amount=20, leverage=5)
    assert r.status_code == 200, r.text
    assert ("market", "BTCUSDT", "BUY", 1.0, False) in Desk.log                       # $20 x 5 / 100
    assert [o["type"] for o in Desk.orders] == ["STOP_MARKET", "TAKE_PROFIT_MARKET", "TAKE_PROFIT_MARKET"] and Desk.orders[0]["trigger"] == 97
    assert act(cl, "open", signal=g, amount=20, leverage=5).status_code == 409          # bitta tangada ikkinchisi ochilmaydi
    with main.Session() as s:
        t = s.query(main.Trade).filter_by(status="open", mode="live").one()
        assert (t.user_id, t.margin, t.leverage) == (1, 20, 5) and s.query(main.Bot).one().active is False
    r = act(cl, "close", symbol="BTCUSDT", pct=100)
    assert r.status_code == 200 and Book().positions() == [] and Desk.orders == []
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 101.0})
    main.eng.tick()
    with main.Session() as s:
        assert s.query(main.Trade).filter_by(mode="live", status="open").count() == 0


def test_lost_answer_still_gets_a_stop(c, monkeypatch):  # noqa: F811
    cl, main = c
    g = _desk(cl, main, monkeypatch)
    Book.lost = True
    assert act(cl, "open", signal=g, amount=20, leverage=5).status_code == 200
    assert Desk.orders[0]["type"] == "STOP_MARKET" and len([x for x in Desk.log if x[0] == "market"]) == 1
    Desk.reset()
    Book.lost, Book.dead = False, True
    r = act(cl, "open", signal=g, amount=20, leverage=5)
    assert r.status_code == 409 and Desk.orders == []


def test_leftover_exits_removed_after_stop(c, monkeypatch):  # noqa: F811
    cl, main = c
    g = _desk(cl, main, monkeypatch)
    assert act(cl, "open", signal=g, amount=20, leverage=5).status_code == 200
    mine = {"id": 9, "algo": False, "type": "LIMIT", "side": "BUY", "trigger": 0, "price": 90, "qty": 1, "all": False}
    Desk.pos, Desk.orders = [], [*Desk.orders[1:], mine]                               # stop urildi, TP'lar qoldi
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 97.0})
    main.eng.tick()
    assert Desk.orders == [mine]                                                       # foydalanuvchining o'z buyurtmasi joyida


def test_manual_only_for_owner_and_no_pinless_form(c, monkeypatch):  # noqa: F811
    cl, main = c
    g = _desk(cl, main, monkeypatch, tg="999")
    assert act(cl, "open", signal=g, amount=20, leverage=5).status_code == 403
    assert act(cl, "close", symbol="BTCUSDT", pct=100).status_code == 403
    assert cl.get("/api/control").json()["manual"] is False
    monkeypatch.setenv("ADMIN_TELEGRAM_IDS", "111")
    cl.post("/trade", data={"symbol": "BTCUSDT", "side": "LONG", "leverage": 5, "margin": 20, "stop": 97, "targets": "104", "mode": "live"})
    assert Desk.log == []


def test_admin_signed_in_by_email_is_the_owner(c, monkeypatch):  # noqa: F811
    """Egasi Telegram'siz (Google/email) admin hisobida ham real savdo qila oladi."""
    cl, main = c
    g = _desk(cl, main, monkeypatch, tg="999")
    assert cl.get("/api/me").json()["mode"] == "virtual"
    with main.Session() as s:
        u = s.get(main.User, 1)
        u.telegram_id, u.is_admin = None, True
        s.commit()
    assert cl.get("/api/me").json()["mode"] == "live" and cl.get("/api/control").json()["manual"] is True
    assert act(cl, "open", signal=g, amount=20, leverage=5).status_code == 200
