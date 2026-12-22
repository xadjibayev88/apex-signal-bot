"""4-bosqich: nazorat markazi, jurnal, himoya va foydalanuvchi amallari. Birja soxta: real buyurtma yuborilmaydi."""
import time
from decimal import Decimal

import pytest
from test_stage3 import FULL, FakeX, broadcast, c, connect, inc  # noqa: F401

PIN = "482913"


class Desk(FakeX):
    """Holati bor soxta birja: pozitsiyalar, shartli buyurtmalar va bekor qilishlar."""
    pos: list = []
    orders: list = []
    log: list = []
    fail: set = set()
    n = 100
    hedge = False
    fill = None
    partial = None

    @staticmethod
    def reset(pos=(), orders=()):
        Desk.pos, Desk.orders, Desk.log, Desk.fail, Desk.hedge, Desk.fill, Desk.partial = [dict(p) for p in pos], [dict(o) for o in orders], [], set(), False, None, None

    def _boom(self, what):
        if what in Desk.fail:
            from app.binance import ExchangeError
            raise ExchangeError(-2021, "x")

    def positions(self): return [p for p in Desk.pos if float(p["positionAmt"])]
    def hedge_mode(self): return Desk.hedge
    def fill_price(self, s, side, qty, since): return Desk.fill
    def premium_index(self): return [{"symbol": "BTCUSDT", "lastFundingRate": "0.0001", "nextFundingTime": 5}]
    def restrictions(self): return {"enableFutures": True, "enableWithdrawals": False, "ipRestrict": False}

    def open_orders(self, symbol):
        self._boom("orders")
        return [dict(o) for o in Desk.orders]

    def market(self, s, side, qty, reduce_only=False):
        self._boom("market")
        Desk.log.append(("market", s, side, float(qty), reduce_only))
        if Desk.partial is not None and reduce_only:
            qty = Decimal(str(Desk.partial))
        for p in Desk.pos:
            if p["symbol"] == s and reduce_only:
                left = abs(Decimal(p["positionAmt"])) - qty
                p["positionAmt"] = str(left if Decimal(p["positionAmt"]) > 0 else -left)
        return {"avgPrice": "100"}

    def conditional(self, s, side, kind, trigger, qty=None, close_position=False):
        self._boom("closepos" if close_position else "cond")
        Desk.n += 1
        Desk.orders.append({"id": Desk.n, "algo": True, "type": kind, "side": side, "trigger": float(trigger), "price": 0, "qty": float(qty or 0), "all": close_position})
        Desk.log.append(("cond", kind, float(trigger), close_position, sum(o["type"] == "STOP_MARKET" for o in Desk.orders)))
        return {"algoId": Desk.n}

    def cancel_order(self, s, oid, algo):
        self._boom("cancel")
        Desk.orders = [o for o in Desk.orders if o["id"] != oid]
        Desk.log.append(("cancel", oid, sum(o["type"] == "STOP_MARKET" for o in Desk.orders)))

    def cancel_all(self, s):
        Desk.orders = []
        Desk.log.append(("cancel_all", s))


def pos(sym="BTCUSDT", amt="1", entry="100", mark="104", liq="82", **k):
    return {"symbol": sym, "positionAmt": amt, "entryPrice": entry, "markPrice": mark, "liquidationPrice": liq, "leverage": "5",
            "unRealizedProfit": str((float(mark) - float(entry)) * float(amt)), "marginType": "isolated", "isolatedMargin": "24", "positionSide": "BOTH", **k}


def order(i, kind, trig, side="SELL"):
    return {"id": i, "algo": True, "type": kind, "side": side, "trigger": trig, "price": 0, "qty": 0, "all": kind == "STOP_MARKET"}


SL, TP = order(1, "STOP_MARKET", 95.0), order(2, "TAKE_PROFIT_MARKET", 110.0)


@pytest.fixture()
def desk(c, monkeypatch):  # noqa: F811
    cl, main = c
    connect(cl, main, monkeypatch)
    monkeypatch.setattr(main, "Binance", Desk)
    monkeypatch.setattr(main.eng, "_client_for", lambda k: Desk())
    Desk.reset([pos()], [SL, TP])
    from app import control
    return cl, main, control


def arm(cl, monkeypatch):
    monkeypatch.setenv("MANUAL_ORDERS_ENABLED", "1")          # faqat test muhiti, birja soxta
    assert cl.post("/api/pin", json={"pin": PIN}).status_code == 200


def act(cl, path, **b):
    return cl.post(f"/api/control/{path}", json={"pin": PIN, "rid": str(time.time_ns()), **b})


def test_position_math():
    from app import guard
    p = guard.position(pos())
    assert (p["side"], p["size"], p["margin"], p["roe"], p["liqPct"]) == ("LONG", 104.0, 20.0, 20.0, 21.15) and not p["near"]
    assert guard.position(pos(mark="86"))["near"] is True
    s = guard.position(pos(amt="-1", mark="110", liq="118"))
    assert s["side"] == "SHORT" and s["left"] == round(8 / 18, 3) and not s["near"]
    assert guard.position(pos(liq="0"))["left"] is None
    assert guard.levels([SL, TP, order(3, "STOP_MARKET", 97.0), order(4, "STOP_MARKET", 99, "BUY")], "LONG") == (97.0, [110.0])


def test_day_loss_counts_open_losses_only():
    from app import guard
    assert guard.day_loss_pct(-50, 950, 0) == 5.0
    assert guard.day_loss_pct(-50, 950, -50) == 10.0
    assert guard.day_loss_pct(-50, 950, 500) == 5.0            # ochiq foyda zararni yopmaydi
    assert guard.day_loss_pct(30, 1030, -10) == 0.0
    now = 20 * 86_400_000 + 3_600_000
    FakeX.rows = [inc("REALIZED_PNL", -5, 0.01, now), inc("COMMISSION", -1, 0.01, now), inc("TRANSFER", 900, 0.01, now),
                  inc("REALIZED_PNL", -100, 0.5, now), inc("COMMISSION", -9, 0.01, now, asset="BNB")]
    assert guard.day_net(FakeX(), now) == -6.0


def test_control_shows_real_account(desk):
    cl, main, _ = desk
    a = cl.get("/api/control").json()
    p = a["account"]["positions"][0]
    assert a["live"] is False and a["manual"] is False
    assert p["stop"] == 95.0 and p["takes"] == [110.0] and p["known"] and p["funding"] == 0.01
    assert a["account"]["risk"]["noStop"] == [] and a["account"]["risk"]["lossPct"] == 0.0


def test_unread_orders_are_not_reported_as_missing_stop(desk):
    cl, *_ = desk
    Desk.fail = {"orders"}
    a = cl.get("/api/control").json()["account"]
    assert a["positions"][0]["known"] is False and a["risk"]["noStop"] == []


def test_control_needs_login(c):  # noqa: F811
    cl, _ = c
    for m, p in (("get", "control"), ("get", "control/journal"), ("get", "keys/check"), ("post", "portfolio/export"), ("post", "control/stop"),
                 ("post", "control/close"), ("post", "control/tpsl"), ("post", "control/notify")):
        r = cl.get(f"/api/{p}") if m == "get" else cl.post(f"/api/{p}", json={})
        assert r.status_code == 401, p


def test_orders_refused_when_server_switch_off(desk, monkeypatch):
    cl, *_ = desk
    monkeypatch.delenv("MANUAL_ORDERS_ENABLED", raising=False)
    monkeypatch.setenv("LIVE_TRADING_ENABLED", "1")            # avto-savdo kaliti qo'lda amallarni ochmaydi
    cl.post("/api/pin", json={"pin": PIN})
    for path, b in (("close", {"symbol": "BTCUSDT"}), ("tpsl", {"symbol": "BTCUSDT", "stop": 90}), ("stop", {"close": True})):
        assert act(cl, path, **b).status_code == 403
    assert Desk.log == []


def test_orders_need_correct_pin_and_fresh_rid(desk, monkeypatch):
    cl, *_ = desk
    monkeypatch.setenv("MANUAL_ORDERS_ENABLED", "1")
    assert act(cl, "close", symbol="BTCUSDT").status_code == 409                       # PIN qo'yilmagan
    arm(cl, monkeypatch)
    assert act(cl, "close", symbol="BTCUSDT", pin="111222").status_code == 403
    assert cl.post("/api/control/close", json={"symbol": "BTCUSDT", "pin": PIN}).status_code == 409   # rid yo'q
    assert Desk.log == []
    one = {"symbol": "BTCUSDT", "pct": 50, "pin": PIN, "rid": "a1"}
    assert cl.post("/api/control/close", json=one).status_code == 200
    assert cl.post("/api/control/close", json=one).status_code == 409                  # ikki marta bosish
    assert [x for x in Desk.log if x[0] == "market"] == [("market", "BTCUSDT", "SELL", 0.5, True)]


def test_full_close_and_validation(desk, monkeypatch):
    cl, *_ = desk
    arm(cl, monkeypatch)
    for pct in (0, 101, "x", None, float("1e9")):
        assert act(cl, "close", symbol="BTCUSDT", pct=pct).status_code == 400
    assert act(cl, "close", symbol="ETHUSDT").status_code == 409
    assert act(cl, "close", symbol="BTCUSDT").json()["ok"]
    assert Desk.log == [("market", "BTCUSDT", "SELL", 1.0, True), ("cancel_all", "BTCUSDT")]
    assert cl.get("/api/control").json()["journal"][0]["kind"] == "order"


def test_failed_close_keeps_stop(desk, monkeypatch):
    cl, *_ = desk
    arm(cl, monkeypatch)
    Desk.fail = {"market"}
    assert act(cl, "close", symbol="BTCUSDT").status_code == 502
    assert [o["id"] for o in Desk.orders] == [1, 2]


def test_hedge_mode_refused(desk, monkeypatch):
    cl, *_ = desk
    arm(cl, monkeypatch)
    Desk.hedge = True
    assert act(cl, "close", symbol="BTCUSDT").status_code == 409 and Desk.log == []


def test_stop_moves_without_gap(desk, monkeypatch):
    cl, *_ = desk
    arm(cl, monkeypatch)
    for bad in (105, 104, 80, -1, "abc"):                       # narxdan yuqori, likvidatsiyadan past, noto'g'ri
        assert act(cl, "tpsl", symbol="BTCUSDT", stop=bad).status_code == 400
    assert Desk.log == []
    assert act(cl, "tpsl", symbol="BTCUSDT", stop=98, take=120).json()["ok"]
    assert all(x[-1] >= 1 for x in Desk.log if x[0] in ("cond", "cancel"))       # har qadamda kamida bitta stop bor
    left = {(o["type"], o["trigger"], o["all"]) for o in Desk.orders}
    assert left == {("STOP_MARKET", 98.0, True), ("TAKE_PROFIT_MARKET", 120.0, True)}


def test_stop_replace_failures_stay_protected(desk, monkeypatch):
    cl, *_ = desk
    arm(cl, monkeypatch)
    Desk.fail = {"closepos"}
    assert act(cl, "tpsl", symbol="BTCUSDT", stop=98).json()["ok"]
    assert [(o["trigger"], o["qty"]) for o in Desk.orders if o["type"] == "STOP_MARKET"] == [(98.0, 1.0)]
    Desk.reset([pos()], [SL, TP])
    Desk.fail = {"cancel"}
    assert act(cl, "tpsl", symbol="BTCUSDT", stop=98).status_code == 502
    assert {o["trigger"] for o in Desk.orders if o["type"] == "STOP_MARKET"} == {95.0, 98.0}
    Desk.reset([pos()], [SL, TP])
    Desk.fail = {"cond"}
    assert act(cl, "tpsl", symbol="BTCUSDT", stop=98).status_code == 502 and Desk.orders == [SL, TP]


def test_emergency_stop_always_pauses(desk, monkeypatch):
    cl, main, _ = desk
    with main.Session() as s:
        s.query(main.Bot).one().active = True
        s.commit()
    assert cl.post("/api/control/stop", json={}).json() == {"ok": True, "paused": True}      # PIN'siz, birjaga tegmaydi
    assert Desk.log == [] and cl.get("/api/autotrade").json()["bot"]["active"] is False
    arm(cl, monkeypatch)
    Desk.reset([pos(), pos("ETHUSDT", amt="-2")], [SL])
    r = act(cl, "stop", close=True).json()
    assert r["closed"] == ["BTCUSDT", "ETHUSDT"] and not Desk().positions()
    assert ("market", "ETHUSDT", "BUY", 2.0, True) in Desk.log


def test_key_check_and_errors(desk):
    cl, main, _ = desk
    r = cl.get("/api/keys/check").json()
    assert r["ok"] and r["hedge"] is False and r["testnet"] and "k" * 30 not in str(r)
    from app import journal
    assert "One-way" in journal.explain("Binance xato -4061: x") and journal.explain("limit") == "limit"


def test_journal_written_by_engine(desk, monkeypatch):
    cl, main, _ = desk
    broadcast(main, monkeypatch, live=False)
    rows = cl.get("/api/control").json()["journal"]
    assert rows[0]["kind"] == "skip" and "o'chirilgan" in rows[0]["text"] and rows[0]["symbol"] == "BTCUSDT"
    cl.post("/api/autotrade", json={"active": False})
    assert cl.get("/api/control/journal").json()["rows"][0]["kind"] == "pause"


def test_live_daily_loss_from_exchange(desk, monkeypatch):
    """Sozlanmagan bot ham kunlik limitga bo'ysunadi; zarar Binance yozuvidan olinadi."""
    cl, main, _ = desk
    now = int(time.time() * 1000)
    FakeX.rows = [{**inc("REALIZED_PNL", -300, 0, now), "time": now - now % 86_400_000 + 1}]
    FakeX.wallet = 700.0
    out, _, calls = broadcast(main, monkeypatch)
    assert out["opened"] == 0 and "kunlik zarar limiti" in out["skipped"][0] and not [x for x in calls if x[0] == "market"]


def test_exposure_limit(desk, monkeypatch):
    cl, main, _ = desk
    orig = main.eng._client_for
    monkeypatch.setattr(Desk, "summary", lambda self: {"wallet": 1000.0, "available": 1000.0, "upnl": 0.0})
    out, _, _ = broadcast(main, monkeypatch, {"maxExposure": 0.1})
    assert orig and out["opened"] == 0 and "umumiy hajm limiti" in out["skipped"][0]
    from app import copyset
    assert copyset.clean(FULL, 20)["maxExposure"] == 0        # eski ilova maydonni yubormaydi


def live_trade(main, **k):
    with main.Session() as s:
        b = s.query(main.Bot).one()
        t = main.Trade(user_id=b.user_id, bot_id=b.id, mode="live", symbol="BTCUSDT", side="LONG", leverage=5, entry_price=100, qty=1, qty_open=1,
                       margin=20, stop=95, targets=[[103, 50], [110, 50]], status="open", breakeven_after_tp1=True, **k)
        s.add(t)
        s.commit()
        return t.id


def test_live_breakeven_after_tp1(desk, monkeypatch):
    cl, main, _ = desk
    tid = live_trade(main)
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 104.0})
    main.eng.tick()
    assert Desk.log == []                                       # TP1 hali olinmagan: hech narsa o'zgarmaydi
    Desk.fill = 103.0
    Desk.pos[0]["positionAmt"] = "0.5"                          # birja TP1'ni bajardi, TP2 qoldi
    main.eng.tick()
    with main.Session() as s:
        t = s.get(main.Trade, tid)
        assert (t.tp_hit, t.qty_open, t.stop, t.realized_pnl) == (1, 0.5, 100, 1.5)
    assert [(o["trigger"], o["all"]) for o in Desk.orders if o["type"] == "STOP_MARKET"] == [(100.0, True)]
    n = len(Desk.log)
    main.eng.tick()
    assert len(Desk.log) == n
    assert {r["kind"] for r in cl.get("/api/control").json()["journal"]} >= {"tp"}


def test_live_breakeven_waits_when_price_below_entry(desk, monkeypatch):
    cl, main, _ = desk
    live_trade(main)
    Desk.pos[0]["positionAmt"], Desk.fill = "0.5", 103.0
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 99.0})
    main.eng.tick()
    assert Desk.log == [] and SL in Desk.orders


def test_liquidation_watch_once(desk):
    cl, main, control = desk
    sent = []
    assert cl.post("/api/control/notify", json={"liq": True}).status_code == 400             # Telegram ulanmagan
    with main.Session() as s:
        s.query(main.User).one().telegram_id = 77
        s.commit()
    assert cl.post("/api/control/notify", json={"liq": True, "zzz": True}).json()["notify"] == {"copy": True, "liq": True}
    run = lambda: control.watch(lambda k: Desk(), lambda ids, t: sent.append((ids, t)))  # noqa: E731
    run()
    Desk.pos = [pos(mark="85")]
    run(), run()
    assert len(sent) == 1 and sent[0][0] == [77] and "likvidatsiya" in sent[0][1]


def test_analytics_and_export(desk):
    cl, main, _ = desk
    from app import portfolio as pf
    now = 100 * 86_400_000
    mk = lambda v, ago, sym="BTCUSDT": {**inc("REALIZED_PNL", v, ago, now), "symbol": sym}  # noqa: E731
    rows = [mk(4, 3), mk(6, 3 - 1e-5), mk(-5, 2, "ETHUSDT"), mk(20, 1), inc("COMMISSION", -1, 1, now)]
    a = pf.analytics(rows, now)
    assert (a["n"], a["w"], a["l"], a["pf"], a["avgWin"], a["best"], a["worst"], a["dd"]) == (3, 2, 1, 6.0, 15.0, 20.0, -5.0, -5.0)
    assert a["last"][0]["pnl"] == 20 and a["symbols"][0]["s"] == "BTCUSDT"
    empty = pf.analytics([], now)
    assert empty["n"] == 0 and empty["pf"] is None and empty["last"] == []
    n = int(time.time() * 1000)
    FakeX.rows = [inc("REALIZED_PNL", 7.5, 1, n)]
    r = cl.post("/api/portfolio/export", json={})
    assert r.status_code == 200 and "Yopilgan PnL" in r.text and "7.5" in r.text and "attachment" in r.headers["content-disposition"]
    assert cl.post("/api/portfolio/export", json={}).status_code == 429


def test_futures_info(desk, monkeypatch):
    cl, main, _ = desk
    monkeypatch.setattr(main, "all_prices", lambda: {"BTCUSDT": 1.0})
    monkeypatch.setattr(Desk, "futures_info", lambda self, s: {"funding": 0.01, "sym": s}, raising=False)
    assert cl.get("/api/futures-info/btc").json()["funding"] == 0.01
    assert cl.get("/api/futures-info/NOPE").status_code == 404


# ---- xavfsizlik tekshiruvidan keyingi holatlar
def test_partial_fill_keeps_stop(desk, monkeypatch):
    cl, main, _ = desk
    arm(cl, monkeypatch)
    Desk.partial = 0.4
    assert "qisman" in act(cl, "close", symbol="BTCUSDT").json()["message"] and SL in Desk.orders
    tid = live_trade(main)
    with main.Session() as s, pytest.raises(main.eng.TradeError):
        main.eng.close_trade(s, s.get(main.Trade, tid))
    assert SL in Desk.orders


def test_unprotected_position_text_is_never_rewritten(desk):
    from app import journal
    t = "XAVF: stop qo'yilmadi va pozitsiyani yopib bo'lmadi, Binance'da qo'lda yoping (Binance xato -2021: x)"
    assert journal.explain(t) == t
    assert journal.explain("stop qo'yilmadi, pozitsiya darhol yopildi: Binance xato -2021: x").startswith("stop qo'yilmadi, pozitsiya darhol yopildi. ")


def test_isolated_open_loss_counts(desk, monkeypatch):
    cl, main, _ = desk
    Desk.reset([pos("ETHUSDT", amt="10", mark="70", liq="60")])
    out, _, _ = broadcast(main, monkeypatch, {"dailyLossPct": 10})
    monkeypatch.setattr(main.eng, "_client_for", lambda k: Desk())
    with main.Session() as s:
        sig = main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104], stop=98, leverage=5, note="x")
        s.add(sig)
        s.flush()
        out = main.eng.broadcast_signal(s, sig)
    assert out["opened"] == 0 and "kunlik zarar limiti" in out["skipped"][0]


def test_manual_reduction_is_not_a_tp(desk, monkeypatch):
    cl, main, _ = desk
    tid = live_trade(main)
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 101.0})
    Desk.pos[0]["positionAmt"], Desk.fill = "0.5", 101.0
    main.eng.tick()
    with main.Session() as s:
        t = s.get(main.Trade, tid)
        assert (t.tp_hit, t.realized_pnl, t.stop) == (0, 0.5, 95)
    assert Desk.log == []


def test_breakeven_respects_better_and_manual_stop(desk, monkeypatch):
    cl, main, _ = desk
    tid = live_trade(main)
    monkeypatch.setattr(main.eng.public, "all_mark_prices", lambda: {"BTCUSDT": 104.0})
    Desk.orders = [order(1, "STOP_MARKET", 102.0)]
    Desk.pos[0]["positionAmt"], Desk.fill = "0.5", 103.0
    main.eng.tick()
    with main.Session() as s:
        assert s.get(main.Trade, tid).stop == 102
    arm(cl, monkeypatch)
    assert act(cl, "tpsl", symbol="BTCUSDT", stop=97).json()["ok"]
    main.eng.tick()
    assert [o["trigger"] for o in Desk.orders] == [97.0]


def test_paused_during_broadcast_and_weight_reserve(desk, monkeypatch):
    cl, main, _ = desk
    from app import engine
    monkeypatch.setattr(engine, "used_weight", lambda: 2000)
    out, _, calls = broadcast(main, monkeypatch)
    assert out["opened"] == 0 and "limiti yaqin" in out["skipped"][0]
    monkeypatch.setattr(engine, "used_weight", lambda: 0)

    def halt(self, s, m):
        with main.Session() as s2:
            s2.query(main.Bot).update({"active": False})
            s2.commit()
    monkeypatch.setattr(FakeX, "set_margin_type", halt)
    main.eng._be_retry.clear()
    seen = []
    monkeypatch.setattr(FakeX, "market", lambda self, *a, **k: seen.append(a))
    try:
        out, _, _ = broadcast(main, monkeypatch)
        assert out["opened"] == 0
    except Exception as e:  # noqa: BLE001 — SQLite bitta yozuvchi: parallel yozuv qulflanishi mumkin
        assert "locked" in str(e)
    assert seen == []


def test_errors_cached_and_guest_cannot_block_portfolio(desk, monkeypatch):
    cl, main, control = desk
    n = []
    from app.binance import ExchangeError

    def boom(self):
        n.append(1)
        raise ExchangeError(-2015, "x")
    monkeypatch.setattr(Desk, "summary", boom)
    for _ in range(4):
        assert cl.get("/api/control").json()["ok"] is False
    assert len(n) == 1
    monkeypatch.setattr(main, "all_prices", lambda: {f"C{i}USDT": 1.0 for i in range(40)})
    monkeypatch.setattr(Desk, "futures_info", lambda self, s: {}, raising=False)
    for i in range(40):
        cl.get(f"/api/futures-info/C{i}")
    control.pf.limiter.take()                                  # portfel limiti band emas


def test_emergency_stop_reports_pause_when_close_refused(desk):
    cl, *_ = desk
    r = act(cl, "stop", close=True)
    assert r.status_code == 403 and r.json()["paused"] is True and "to'xtatildi" in r.json()["message"]


def test_exposure_limit_survives_old_client(desk):
    cl, *_ = desk
    cl.post("/api/autotrade", json={"copy": {**FULL, "maxExposure": 3}})
    assert cl.post("/api/autotrade", json={"copy": FULL}).json()["bot"]["copy"]["maxExposure"] == 3
