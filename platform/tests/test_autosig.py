import math
import sys
from datetime import timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_platform import env, signup  # noqa: E402,F401  (fixture)

M15 = 15 * 60_000


def uptrend_with_pullback():
    c = [100 * (1.002 ** i) for i in range(260)]
    c += [c[-1] * (0.997 ** k) for k in range(1, 9)]
    c += [c[-1] * 1.012]
    return c


def bars(closes):
    from app.autosig.strategy import Candle
    return [Candle(i * M15, x, x * 1.002, x * 0.998, x, (i + 1) * M15 - 1) for i, x in enumerate(closes)]


@pytest.fixture()
def auto(env, monkeypatch):
    c, engine, main, fake = env
    from app.autosig import service
    closes = uptrend_with_pullback()
    fake.prices["BTCUSDT"] = closes[-1]
    fake.rules = lambda sym: None
    cfg = {**service.config(), "enabled": True, "symbols": ["BTCUSDT"], "app_url": "https://apex.example", "telegram": "channel"}
    monkeypatch.setattr(service.telegram, "configured", lambda: True)
    sent = []

    def send(text, reply_to=None):
        sent.append((text, reply_to))
        return 1000 + len(sent)

    return c, engine, main, fake, service, cfg, (lambda sym, tf: bars(closes)), send, sent


STRAT = {"ema_fast": 50, "ema_slow": 200, "rsi_period": 14, "rsi_level": 50, "atr_period": 14, "atr_mult": 1.5,
         "min_stop_pct": 0.3, "tp_r": [1, 2, 3]}


def test_strategy_long_short_and_quiet_market():
    from app.autosig.strategy import find_signal
    up = find_signal("BTCUSDT", bars(uptrend_with_pullback()), STRAT)
    assert up and up.side == "LONG" and up.stop < up.entry < up.targets[0]
    down = find_signal("BTCUSDT", bars([10_000 / x for x in uptrend_with_pullback()]), STRAT)
    assert down and down.side == "SHORT" and down.stop > down.entry > down.targets[0]
    assert find_signal("X", bars([100 + math.sin(i / 3) for i in range(300)]), STRAT) is None


def test_scan_publishes_once_and_engine_tracks_to_channel(auto):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    with main.Session() as s:
        new = service.scan(s, cfg, fetch)
        s.commit()
        assert len(new) == 1
        sig = new[0]
        assert sig.side == "LONG" and sig.note.startswith(service.AUTO_MARK) and sig.entry == fake.prices["BTCUSDT"]
        assert s.scalar(main.select(main.Trade).where(main.Trade.signal_id == sig.id, main.Trade.mode == "reference"))
        assert service.scan(s, cfg, fetch) == []          # ochiq signal bor: takrorlanmaydi
        service.sync_posts(s, cfg, send)
        s.commit()
        sid, entry, tps = sig.id, sig.entry, list(sig.targets)
    assert "$BTC -> LONG" in sent[0][0] and "Таргеты" in sent[0][0] and "apex.example/signals" in sent[0][0]

    fake.prices["BTCUSDT"] = tps[0] * 1.0001      # TP1
    engine.tick()
    fake.prices["BTCUSDT"] = entry * 0.999         # zararsiz stop
    engine.tick()
    with main.Session() as s:
        service.sync_posts(s, cfg, send)
        s.commit()
        sig = s.get(main.Signal, sid)
        assert sig.closed is not None and sig.status == "tp1" and sig.result_pct > 0
    texts = [t for t, _ in sent]
    assert "Target 1" in texts[1] and sent[1][1] == 1001          # birinchi xabarga javob
    assert "yopildi" in texts[2] and "+" in texts[2] and sent[2][1] == 1001
    with main.Session() as s:
        assert service.sync_posts(s, cfg, send) == 0             # qayta yuborilmaydi
        assert service.scan(s, cfg, fetch) == []                 # cooldown


def test_stop_loss_message_and_stats_api(auto):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    with main.Session() as s:
        sig = service.scan(s, cfg, fetch)[0]
        service.sync_posts(s, cfg, send)
        s.commit()
        stop = sig.stop
    fake.prices["BTCUSDT"] = stop * 0.999
    engine.tick()
    with main.Session() as s:
        service.sync_posts(s, cfg, send)
        s.commit()
    assert "Stop urildi" in sent[-1][0] and "-" in sent[-1][0]
    st = c.get("/api/signals/stats").json()
    assert st["all"]["total"] == 1 and st["all"]["losses"] == 1 and st["day"]["winrate"] == 0 and st["open"] == 0


def test_old_or_manual_signals(auto):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    with main.Session() as s:
        old = main.Signal(symbol="ETHUSDT", side="LONG", entry=1, targets=[2], stop=0.5, created=service.now() - timedelta(hours=1))
        s.add(old)
        s.flush()
        service.sync_posts(s, {**cfg, "post_manual": True}, send)
        assert sent == []                               # eski signal kanalga chiqmaydi
        man = main.Signal(symbol="XRPUSDT", side="SHORT", entry=1, targets=[0.9], stop=1.1, premium=True)
        s.add(man)
        s.flush()
        service.sync_posts(s, {**cfg, "post_manual": True}, send)
    assert len(sent) == 1 and "Premium" in sent[0][0] and "Стоп" not in sent[0][0]   # premium darajalari yashirin


def test_expire_and_daily_report(auto):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    with main.Session() as s:
        sig = service.scan(s, cfg, fetch)[0]
        sig.created = service.now() - timedelta(hours=49)
        s.commit()
        service.expire(s, cfg)
        s.commit()
        assert s.get(main.Signal, sig.id).closed is not None
        r = service.due_report(s, {**cfg, "report_hour": 0})
        assert r and "Kunlik hisobot" in r and "Signallar: 1" in r
        s.commit()
        assert service.due_report(s, {**cfg, "report_hour": 0}) is None   # kuniga bir marta
        assert service.due_report(s, {**cfg, "report_hour": 24}) is None


def test_signals_page_shows_period_stats(auto):
    c = auto[0]
    signup(c)
    assert 'id="period-stats"' in c.get("/signals").text


def test_bot_mode_sends_auto_signal_and_results_to_linked_users_only(auto, monkeypatch):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    cfg = {**cfg, "telegram": "bot"}
    monkeypatch.setattr(service.au, "BOT_TOKEN", "x")
    dm = []
    bot = lambda ids, text: dm.append((tuple(ids), text))  # noqa: E731
    with main.Session() as s:
        s.add(main.User(email="a@x.uz", password_hash="x", telegram_id=111, tg_notify=True))
        s.add(main.User(email="b@x.uz", password_hash="x", telegram_id=222, tg_notify=False))
        s.add(main.User(email="c@x.uz", password_hash="x"))
        sig = service.scan(s, cfg, fetch)[0]
        manual = main.Signal(symbol="ETHUSDT", side="LONG", entry=1, targets=[2], stop=0.5)
        s.add(manual)
        s.flush()
        service.sync_posts(s, cfg, send, bot)
        s.commit()
        stop = sig.stop
    assert sent == []                                    # kanalga hech narsa
    assert len(dm) == 1 and dm[0][0] == (111,) and "$BTC -> LONG" in dm[0][1]   # qo'lda signal botga qayta yuborilmaydi
    fake.prices["BTCUSDT"] = stop * 0.999
    engine.tick()
    with main.Session() as s:
        service.sync_posts(s, cfg, send, bot)
    assert "Stop urildi" in dm[-1][1] and sent == []


def test_daily_cap_and_max_open(auto):
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    with main.Session() as s:
        for i in range(5):
            s.add(main.Signal(symbol=f"X{i}USDT", side="LONG", entry=1, targets=[2], stop=0.5, closed=service.now(),
                              note=service.AUTO_MARK + " · 1h"))
        s.flush()
        assert service.scan(s, cfg, fetch) == []         # 24 soatda 5 ta limit
        assert service.scan(s, {**cfg, "max_per_day": 6}, fetch)
