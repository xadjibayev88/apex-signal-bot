"""3-bosqich: portfel (income → PnL, hamyon tarixi), strategiyalar, nusxa sozlamalari va ularning dvigatelga ta'siri.
Birja soxta (mock): hech qanday real buyurtma yuborilmaydi."""
import sys
import time
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace as NS

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
DAY = 86_400_000


@pytest.fixture()
def c(tmp_path, monkeypatch):
    for k, v in {"DATABASE_URL": f"sqlite:///{tmp_path}/s.db", "ENGINE_DISABLED": "1", "SECRET_KEY": "t",
                 "LOGIN_BOT_TOKEN": "", "APEX_FREE_ALL": "1"}.items():
        monkeypatch.setenv(k, v)
    monkeypatch.delenv("LIVE_TRADING_ENABLED", raising=False)
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main
    with TestClient(main.app) as cl:
        yield cl, main


def inc(kind, v, ago_days, now, asset="USDT", tid=None):
    return {"incomeType": kind, "income": str(v), "asset": asset, "time": now - int(ago_days * DAY), "tranId": tid or time.time_ns(), "symbol": "BTCUSDT"}


class FakeX:
    """Binance mijozining soxtasi: hisob, daromad tarixi va yuborilgan buyurtmalar jurnali."""
    rows: list = []
    bal, wallet, fail = 1000.0, 1000.0, False
    calls: list = []

    def __init__(self, *a, **k): pass
    def sync_time(self): pass
    def summary(self):
        if FakeX.fail:
            from app.binance import ExchangeError
            raise ExchangeError(-2015, "Invalid API-key")
        return {"wallet": FakeX.wallet, "available": FakeX.bal, "upnl": 25.0}
    def balance(self): return FakeX.bal
    def restrictions(self): return {"enableFutures": True, "enableWithdrawals": False}
    def income(self, start, end, limit): return [r for r in FakeX.rows if start <= r["time"] <= end][:limit]
    def positions(self): return []
    def hedge_mode(self): return False
    def rules(self, s): return NS(tick=Decimal("0.1"), step=Decimal("0.001"), min_qty=Decimal("0.001"), min_notional=Decimal("5"))
    def set_margin_type(self, s, m): FakeX.calls.append(("margin", m))
    def set_leverage(self, s, lev): FakeX.calls.append(("lev", lev))
    def market(self, s, side, qty, reduce_only=False):
        FakeX.calls.append(("market", side, float(qty)))
        return {"avgPrice": "100"}
    def conditional(self, *a, **k): FakeX.calls.append(("cond", a[2]))
    def cancel_all(self, s): pass


def connect(cl, main, monkeypatch):
    FakeX.rows, FakeX.calls, FakeX.bal, FakeX.wallet, FakeX.fail = [], [], 1000.0, 1000.0, False
    monkeypatch.setattr(main, "Binance", FakeX)
    assert cl.post("/api/auth/register", json={"email": "a@b.uz", "password": "12345678", "name": "Ali"}).json()["ok"]
    assert cl.post("/api/keys", json={"apiKey": "k" * 30, "apiSecret": "s" * 30, "testnet": True}).json()["ok"]


FULL = {"mode": "pct", "sizePct": 5, "fixedUsdt": 20, "leverage": 5, "margin": "ISOLATED", "maxPositions": 2, "dailyLossPct": 10,
        "slipPct": 0, "breakeven": True, "sources": ["manual", "auto"], "symbolMode": "all", "symbols": []}


# ------------------------------------------------------------------ portfel
def test_summarize_periods_and_wallet_curve():
    from app import portfolio as pf
    now = 1_800_000_000_000
    rows = [inc("REALIZED_PNL", 10, 0, now), inc("COMMISSION", -1, 0, now), inc("REALIZED_PNL", -4, 3, now),
            inc("FUNDING_FEE", -0.5, 3, now), inc("TRANSFER", 100, 10, now), inc("COMMISSION", -0.001, 0, now, asset="BNB")]
    d = pf.summarize(rows, 500.0, now)
    p = d["periods"]
    assert p["day"]["net"] == 9 and p["week"]["net"] == 4.5 and p["month"]["net"] == 4.5   # o'tkazma foyda emas
    assert p["week"]["green"] == 1 and p["week"]["red"] == 1 and p["day"]["fills"] == 1
    assert d["wallet"][-1]["v"] == 500 and d["wallet"][-2]["v"] == 491                     # bugungi +9 dan oldin
    assert d["wallet"][0]["v"] == 395.5 and d["otherFees"] is True                         # 100 USDT o'tkazmadan oldin
    assert pf.summarize(rows, 500.0, now, complete=False)["wallet"] == []


def test_income_paging_dedupes():
    from app import portfolio as pf
    now = int(time.time() * 1000)
    rows = [inc("REALIZED_PNL", 1, 50 - i / 100, now, tid=i) for i in range(2500)]
    x = NS(income=lambda a, b, n: [r for r in rows if a <= r["time"] <= b][:n])
    got, full = pf.fetch_income(x, now)
    assert len(got) == 2500 and full
    many = [inc("REALIZED_PNL", 1, 80 - i / 1000, now, tid=i) for i in range(9000)]
    x = NS(income=lambda a, b, n: [r for r in many if a <= r["time"] <= b][:n])
    assert pf.fetch_income(x, now)[1] is False


def test_exposure():
    from app import portfolio as pf
    pos = [{"symbol": "BTCUSDT", "side": "LONG", "amt": 1, "mark": 300.0}, {"symbol": "ETHUSDT", "side": "SHORT", "amt": 2, "mark": 50.0}]
    e = pf.exposure(pos, 200)
    assert e["gross"] == 400 and e["net"] == 200 and e["lev"] == 2 and e["top"] == {"symbol": "BTCUSDT", "share": 75}
    assert pf.exposure([], 0) == {"long": 0, "short": 0, "gross": 0, "net": 0, "lev": 0.0, "n": 0, "top": None}


def test_portfolio_endpoint(c, monkeypatch):
    cl, main = c
    assert cl.get("/api/portfolio", follow_redirects=False).status_code != 200              # kirmagan
    connect(cl, main, monkeypatch)
    now = int(time.time() * 1000)
    FakeX.rows = [inc("REALIZED_PNL", 12.5, 0, now)]
    d = cl.get("/api/portfolio").json()
    assert d["ok"] and d["periods"]["day"]["net"] == 12.5 and len(d["days"]) == 90
    assert d["equity"][-1]["v"] == 1025.0                                                    # shu soat o'lchovi saqlandi
    FakeX.rows = []
    assert cl.get("/api/portfolio").json()["periods"]["day"]["net"] == 12.5                  # kesh
    main._pf_cache.clear()
    FakeX.fail = True
    r = cl.get("/api/portfolio")
    assert r.status_code == 502 and r.json()["connected"] and "kkkk" not in r.text


def test_snapshot_one_row_per_hour(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    from app import portfolio as pf
    with main.Session() as s:
        for w in (100.0, 110.0):
            pf.record(s, 1, 1, {"wallet": w, "upnl": 1.0}, at=7200.5)
            s.commit()
        pf.record(s, 1, 1, {"wallet": 120.0, "upnl": 0.0}, at=10801)
        s.commit()
        rows = s.query(main.pf.EquitySnap).order_by(main.pf.EquitySnap.hour).all()
        assert [(r.hour, r.equity) for r in rows] == [(7200, 111.0), (10800, 120.0)]
    monkeypatch.setattr(pf.time, "sleep", lambda *_: None)
    assert pf.snapshot_all(lambda k: FakeX()) == 1


# ------------------------------------------------------------------ strategiyalar
def test_strategies_split_real_sources(c):
    cl, main = c
    with main.Session() as s:
        for note, res, st in (("🤖 Avto-signal · 15m", 50, "tp3"), ("🤖 Avto-signal · 15m", -50, "stopped"), ("✍️ Muallif signali", 20, "tp1")):
            s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104], stop=96, leverage=20, note=note,
                              status=st, result_pct=res, closed=main.eng.now()))
        s.add(main.Signal(symbol="ETHUSDT", side="SHORT", entry=10, targets=[9], stop=11, leverage=20, note="x"))
        s.commit()
    d = cl.get("/api/strategies").json()
    m, a = d["strategies"]
    assert (m["id"], m["n"], m["open"], m["wr"], m["pf"]) == ("manual", 1, 1, 100, None)
    assert (a["id"], a["n"], a["wr"], a["pf"]) == ("auto", 2, 50, 1.0)
    assert a["ret"] == -0.2 and a["dd"] == 5.0 and a["curve"] == [100, 105, 99.75]
    assert "email" not in str(d)


def test_strategies_empty(c):
    cl, _ = c
    for x in cl.get("/api/strategies").json()["strategies"]:
        assert x["n"] == 0 and x["wr"] is None and x["pf"] is None and x["curve"] == [100.0]


# ------------------------------------------------------------------ usta (sozlamalar)
def test_copy_settings_validated_on_server(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    b = cl.get("/api/autotrade").json()["bot"]
    assert b["configured"] is False and b["copy"]["mode"] == "pct"
    bad = [{"sizePct": 80}, {"leverage": 125}, {"margin": "X"}, {"sources": []}, {"sources": ["fake"]}, {"symbolMode": "only"},
           {"dailyLossPct": float("inf")}, {"fixedUsdt": "abc"}, {"symbols": ["A"] * 41}, {"maxPositions": None}]
    for p in bad:
        import json
        r = cl.post("/api/autotrade", content=json.dumps({"copy": {**FULL, **p}}), headers={"content-type": "application/json"})
        assert r.status_code == 400, p
    assert cl.get("/api/autotrade").json()["bot"]["configured"] is False                     # xato hech narsani saqlamaydi
    r = cl.post("/api/autotrade", json={"copy": {**FULL, "symbolMode": "only", "symbols": ["btc", "ETHUSDT", "btc", "<b>"]}}).json()["bot"]
    assert r["configured"] and r["copy"]["symbols"] == ["BTCUSDT", "BUSDT", "ETHUSDT"] and r["leverage"] == 5 and r["sizePct"] == 5
    r = cl.post("/api/autotrade", json={"sizePct": 7}).json()["bot"]                          # eski tugma to'plamni ham yangilaydi
    assert r["copy"]["sizePct"] == 7 and r["copy"]["symbolMode"] == "only"


def test_skip_reasons():
    from app import copyset as cs
    sig = NS(symbol="BTCUSDT", side="LONG", entry=100.0, note="🤖 Avto")
    assert cs.skip_reason(None, sig, 200) == ""                                              # sozlanmagan — eski tartib
    assert cs.skip_reason(FULL, sig, 200) == ""
    assert "tanlanmagan" in cs.skip_reason({**FULL, "sources": ["manual"]}, sig, 100)
    assert cs.skip_reason({**FULL, "symbolMode": "only", "symbols": ["ETHUSDT"]}, sig, 100)
    assert cs.skip_reason({**FULL, "symbolMode": "except", "symbols": ["BTCUSDT"]}, sig, 100)
    assert cs.skip_reason({**FULL, "slipPct": 0.5}, sig, 101)
    assert not cs.skip_reason({**FULL, "slipPct": 0.5}, sig, 99)                              # yaxshiroq narx — nusxalanadi
    assert cs.skip_reason({**FULL, "slipPct": 0.5}, NS(symbol="BTCUSDT", side="SHORT", entry=100.0, note=""), 99)


def broadcast(main, monkeypatch, copy=None, note="✍️", live=True, sig_lev=20, **kw):
    if live:
        monkeypatch.setenv("LIVE_TRADING_ENABLED", "1")                                      # faqat test muhiti, birja soxta
    monkeypatch.setattr(main.eng, "_client_for", lambda k: FakeX())
    monkeypatch.setattr(main.eng.public, "mark_price", lambda s: 100.0)
    FakeX.calls = []
    with main.Session() as s:
        bot = s.query(main.Bot).one()
        bot.active, bot.leverage, bot.size_pct = True, 20, 5.0
        if copy:
            from app import copyset
            copyset.apply(bot, copyset.clean({**FULL, **copy}, 20))
        sig = main.Signal(symbol="BTCUSDT", side="LONG", entry=100, targets=[104], stop=98, leverage=sig_lev, note=note)
        s.add(sig)
        s.flush()
        out = main.eng.broadcast_signal(s, sig, **kw)
        s.commit()
        t = s.query(main.Trade).filter(main.Trade.mode == "live").order_by(main.Trade.id.desc()).first()
        return out, (t.margin, t.leverage) if t else None, list(FakeX.calls)


def test_unconfigured_bot_trades_exactly_as_before(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out, t, calls = broadcast(main, monkeypatch, size_pct=10.0, cap_leverage=True, sig_lev=10)
    assert out["opened"] == 1 and t == (100.0, 10) and ("margin", "ISOLATED") in calls


def test_configured_bot_uses_user_choice(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out, t, calls = broadcast(main, monkeypatch, {"mode": "fixed", "fixedUsdt": 50, "leverage": 4, "margin": "CROSSED"}, size_pct=10.0)
    assert out["opened"] == 1 and t == (50.0, 4) and ("margin", "CROSSED") in calls and ("lev", 4) in calls


def test_configured_filters_block_order(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out, t, calls = broadcast(main, monkeypatch, {"sources": ["auto"]})
    assert out["opened"] == 0 and t is None and calls == [] and "tanlanmagan" in out["skipped"][0]


def test_daily_loss_blocks_live(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    with main.Session() as s:
        s.add(main.Trade(user_id=1, bot_id=s.query(main.Bot).one().id, mode="live", symbol="XUSDT", side="LONG", entry_price=1, qty=1,
                         qty_open=0, margin=1, stop=1, targets=[], status="closed", realized_pnl=-150, closed=main.eng.now()))
        s.commit()
    out, _, calls = broadcast(main, monkeypatch, {"dailyLossPct": 10})
    assert out["opened"] == 0 and "kunlik zarar" in out["skipped"][0] and not [x for x in calls if x[0] == "market"]


def test_no_order_when_live_disabled(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out, _, calls = broadcast(main, monkeypatch, {"mode": "fixed"}, live=False)
    assert out["opened"] == 0 and calls == [] and "o'chirilgan" in out["skipped"][0]


def test_old_database_gets_new_column(tmp_path, monkeypatch):
    import sqlite3
    p = tmp_path / "old.db"
    db = sqlite3.connect(p)
    db.execute("CREATE TABLE bots (id INTEGER PRIMARY KEY, user_id INTEGER, name VARCHAR(60))")
    db.commit()
    db.close()
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{p}")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from app.db import init_db
    init_db()
    init_db()
    cols = {r[1] for r in sqlite3.connect(p).execute("PRAGMA table_info(bots)")}
    assert "copy_set" in cols


# ------------------------------------------------------------------ xavfsizlik tekshiruvidan keyin
def _stop_fails(main, monkeypatch, close_ok):
    from app.binance import ExchangeError

    def cond(self, *a, **k): raise ExchangeError(-2021, "stop")
    def cancel(self, s): raise ExchangeError(429, "limit")

    def market(self, s, side, qty, reduce_only=False):
        FakeX.calls.append(("market", side, reduce_only))
        if reduce_only and not close_ok:
            raise ExchangeError("NET", "x")
        return {"avgPrice": "100"}
    monkeypatch.setattr(FakeX, "conditional", cond)
    monkeypatch.setattr(FakeX, "cancel_all", cancel)
    monkeypatch.setattr(FakeX, "market", market)
    monkeypatch.setattr(main.eng.time, "sleep", lambda x: None)


def test_stop_failure_closes_even_if_cancel_fails(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    _stop_fails(main, monkeypatch, True)
    out, _, calls = broadcast(main, monkeypatch)
    assert out["opened"] == 0 and ("market", "SELL", True) in calls and "darhol yopildi" in out["skipped"][0]


def test_unclosable_position_stays_tracked(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    _stop_fails(main, monkeypatch, False)
    out, _, calls = broadcast(main, monkeypatch)
    assert calls.count(("market", "SELL", True)) == 3 and "XAVF" in out["skipped"][0]
    with main.Session() as s:
        t = s.query(main.Trade).filter(main.Trade.mode == "live").one()
        assert t.status == "open" and t.qty > 0


def test_fixed_amount_capped_and_fresh_price_checked(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out, _, calls = broadcast(main, monkeypatch, {"mode": "fixed", "fixedUsdt": 400})
    assert out["opened"] == 0 and "25%" in out["skipped"][0] and not [x for x in calls if x[0] == "market"]


def test_late_price_rechecked_per_user(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    out = {}

    def run():
        px = iter([100.0, 101.0])                                                               # tarqatishda 100, navbat kelganda 101
        monkeypatch.setattr(main.eng.public, "mark_price", lambda s: next(px, 101.0))
    real = main.eng.broadcast_signal
    monkeypatch.setattr(main.eng, "broadcast_signal", lambda *a, **k: (run(), real(*a, **k))[1])
    out, _, calls = broadcast(main, monkeypatch, {"slipPct": 0.5})
    assert out["opened"] == 0 and "uzoqlashgan" in out["skipped"][0] and not [x for x in calls if x[0] == "market"]


def test_prefixed_coins_and_strict_types():
    from app import copyset as cs
    sig = NS(symbol="1000PEPEUSDT", side="LONG", entry=1, note="")
    assert cs.skip_reason({**FULL, "symbolMode": "except", "symbols": ["PEPEUSDT"]}, sig, 1)
    assert cs.base("1INCHUSDT") == "1INCH" and cs.base("1MBABYDOGEUSDT") == "BABYDOGE"
    for p in ({"leverage": 10 ** 400}, {"leverage": True}, {"breakeven": "false"}):
        with pytest.raises(cs.CopyError):
            cs.clean({**FULL, **p}, 20)


def test_portfolio_errors_cached_and_limited(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    n = []
    from app.binance import ExchangeError

    def boom(self):
        n.append(1)
        raise ExchangeError(429, "limit")
    monkeypatch.setattr(FakeX, "summary", boom)
    assert [cl.get("/api/portfolio").status_code for _ in range(4)] == [502] * 4
    assert len(n) == 1 and main.pf.limiter.paused()
    lim = main.pf.Limiter()
    for _ in range(lim.PER_MIN):
        lim.take()
    with pytest.raises(ExchangeError):
        lim.take()


def test_key_delete_drops_cached_account(c, monkeypatch):
    cl, main = c
    connect(cl, main, monkeypatch)
    assert cl.get("/api/portfolio").json()["ok"] and main._pf_cache
    kid = cl.get("/api/keys").json()["keys"][0]["id"]
    assert cl.delete(f"/api/keys/{kid}").json()["ok"]
    assert not main._pf_cache
    with main.Session() as s:
        assert s.query(main.EquitySnap).count() == 0


# ------------------------------------------------------------------ USDT'dan boshqa aktivlar va signallar taqvimi
def test_usdc_income_counts_but_not_in_usdt_wallet(c):
    from app import portfolio as pf
    now = int(time.time() * 1000)
    rows = [inc("REALIZED_PNL", 10, 1, now), inc("REALIZED_PNL", 7, 1, now, asset="USDC"), inc("COMMISSION", -1, 1, now, asset="BNB")]
    d = pf.summarize(rows, 100.0, now)
    assert d["periods"]["week"]["pnl"] == 17 and d["otherFees"] is True
    assert d["wallet"][0]["v"] == 90 and d["wallet"][-1]["v"] == 100      # USDC foydasi USDT hamyoniga qo'shilmaydi


def test_summary_keeps_usdt_and_lists_other_assets(c, monkeypatch):
    from app.binance import Binance
    x = Binance("k" * 20, "s" * 20)
    monkeypatch.setattr(x, "_request", lambda *a, **k: [
        {"asset": "USDC", "balance": "25.5", "availableBalance": "25.5"}, {"asset": "BNB", "balance": "0", "availableBalance": "0"},
        {"asset": "USDT", "balance": "3", "availableBalance": "2", "crossUnPnl": "1"}])
    assert x.summary() == {"wallet": 3.0, "available": 2.0, "upnl": 1.0, "other": {"USDC": 25.5}}


def test_stats_days_by_tashkent_date(c):
    from datetime import datetime, timezone
    cl, main = c
    with main.Session() as s:
        for h, r in ((datetime(2026, 12, 1, 20, tzinfo=timezone.utc), 30.0), (datetime(2026, 12, 2, 3, tzinfo=timezone.utc), -10.0)):
            s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=100, stop=98, targets=[102], leverage=10, status="closed", result_pct=r, closed=h))
        s.commit()
    assert cl.get("/api/stats").json()["days"] == [{"d": "2026-12-02", "n": 2, "w": 1, "net": 20.0}]
