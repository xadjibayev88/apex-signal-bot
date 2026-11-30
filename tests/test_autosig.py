import json
import math
from pathlib import Path

import pytest

from apexbot.autosig import messages, stats, tracker
from apexbot.autosig.engine import DEFAULTS, Engine, round_tick, settings
from apexbot.autosig.indicators import atr, ema, rsi
from apexbot.autosig.store import Store
from apexbot.autosig.strategy import Candle, find_signal
from apexbot.autosig.webapp import payload
from apexbot.parser import parse_signal

M = 60_000


def bars(closes, tf=15 * M, start=0, spread=0.002):
    return [Candle(start + i * tf, c, c * (1 + spread), c * (1 - spread), c, start + (i + 1) * tf - 1) for i, c in enumerate(closes)]


def uptrend_with_pullback():
    c = [100 * (1.002 ** i) for i in range(260)]          # barqaror o'sish
    c += [c[-1] * (0.997 ** k) for k in range(1, 9)]      # pullback (RSI 50 dan pastga)
    c += [c[-1] * 1.012]                                  # qaytish: RSI 50 ni kesib o'tadi
    return c


# ---------- indikatorlar
def test_indicators_basic():
    assert ema([1, 2, 3, 4], 2) == [None, 1.5, 2.5, 3.5]
    assert rsi([float(i) for i in range(30)])[-1] == 100.0
    assert rsi([float(30 - i) for i in range(30)])[-1] == 0.0
    a = atr([2.0] * 20, [1.0] * 20, [1.5] * 20)
    assert a[-1] == pytest.approx(1.0)


# ---------- strategiya
def test_long_signal_on_pullback_in_uptrend():
    idea = find_signal("BTCUSDT", bars(uptrend_with_pullback()), dict(DEFAULTS))
    assert idea and idea.side == "LONG"
    assert idea.stop < idea.entry < idea.targets[0] < idea.targets[-1]
    assert (idea.targets[0] - idea.entry) == pytest.approx(idea.entry - idea.stop)


def test_short_is_mirror():
    c = [1 / x * 10_000 for x in uptrend_with_pullback()]
    idea = find_signal("BTCUSDT", bars(c), dict(DEFAULTS))
    assert idea and idea.side == "SHORT" and idea.stop > idea.entry > idea.targets[0]


def test_no_signal_without_history_or_trend():
    assert find_signal("X", bars([100.0] * 100), dict(DEFAULTS)) is None
    assert find_signal("X", bars([100 + math.sin(i / 3) for i in range(300)]), dict(DEFAULTS)) is None


# ---------- kuzatish (TP/SL)
def sig(side="LONG"):
    s = {"id": 1, "symbol": "BTCUSDT", "side": side, "entry": 100.0, "stop": 98.0, "sl_now": 98.0,
         "targets": [102.0, 104.0, 106.0] if side == "LONG" else [98.0, 96.0, 94.0], "tp_split": [50, 30, 20],
         "hit": 0, "status": "open", "opened_at": 0, "leverage": 1, "tf": "15m", "rr": 3.0, "reason": "t"}
    if side == "SHORT":
        s.update(stop=102.0, sl_now=102.0)
    return s


def one(t, h, lo, c=None):
    return Candle(t * M, c or (h + lo) / 2, h, lo, c or (h + lo) / 2, t * M + M - 1)


def test_stop_loss_is_minus_one_r():
    s = sig()
    ev = tracker.update(s, [one(0, 100.5, 99.5), one(1, 99.9, 97.9)], DEFAULTS, 2 * M)
    assert [e["type"] for e in ev] == ["closed"] and s["close_reason"] == "sl"
    assert s["pnl_pct"] == pytest.approx(-2.0) and s["pnl_r"] == pytest.approx(-1.0)


def test_all_targets_with_partial_weights():
    s = sig()
    ev = tracker.update(s, [one(0, 102.1, 100), one(1, 104.2, 102), one(2, 106.5, 104)], DEFAULTS, 3 * M)
    assert [e["type"] for e in ev] == ["tp", "tp", "tp", "closed"] and s["close_reason"] == "tp_all"
    assert s["pnl_pct"] == pytest.approx(0.5 * 2 + 0.3 * 4 + 0.2 * 6)


def test_breakeven_after_tp1():
    s = sig()
    tracker.update(s, [one(0, 102.1, 100.5)], DEFAULTS, M)
    assert s["sl_now"] == 100.0
    tracker.update(s, [one(1, 101, 99.9)], DEFAULTS, 2 * M)
    assert s["close_reason"] == "breakeven" and s["pnl_pct"] == pytest.approx(0.5 * 2)


def test_same_candle_counts_stop_first():
    s = sig()
    tracker.update(s, [one(0, 102.5, 97.5)], DEFAULTS, M)
    assert s["close_reason"] == "sl" and s["hit"] == 0


def test_short_tp_then_trailing_stop():
    s = sig("SHORT")
    tracker.update(s, [one(0, 100, 97.9), one(1, 98, 95.9)], DEFAULTS, 2 * M)
    assert s["hit"] == 2 and s["sl_now"] == 98.0
    tracker.update(s, [one(2, 98.1, 97)], DEFAULTS, 3 * M)
    assert s["close_reason"] == "sl_after_tp"
    assert s["pnl_pct"] == pytest.approx(0.5 * 2 + 0.3 * 4 + 0.2 * 2)


def test_candles_not_processed_twice_and_expiry():
    s = sig()
    c = [one(0, 100.5, 99.5)]
    tracker.update(s, c, DEFAULTS, M)
    assert tracker.update(s, c, DEFAULTS, M) == []
    ev = tracker.update(s, c, {**DEFAULTS, "max_hours": 0.01}, 3600_000)
    assert s["close_reason"] == "expired" and ev[-1]["type"] == "closed"


# ---------- statistika va xabarlar
def test_stats():
    a, b = sig(), sig()
    tracker.update(a, [one(0, 102.1, 100), one(1, 104.2, 102), one(2, 106.5, 104)], DEFAULTS, 3 * M)
    tracker.update(b, [one(0, 99, 97)], DEFAULTS, M)
    s = stats.summarize([a, b])
    assert (s["total"], s["wins"], s["losses"], s["win_rate"]) == (2, 1, 1, 50.0)
    assert s["pnl_pct"] == pytest.approx(3.4 - 2.0)


def test_channel_text_is_readable_by_existing_parser():
    s = sig()
    p = parse_signal(messages.signal_text(s))
    assert (p.symbol, p.side, p.entry, p.stop, p.targets) == ("BTCUSDT", "LONG", 100.0, 98.0, (102.0, 104.0, 106.0))
    tracker.update(s, [one(0, 99, 97)], DEFAULTS, M)
    assert "-2.00%" in messages.event_text(s, {"type": "closed"})


def test_round_tick():
    assert round_tick(0.123456, "0.0001") == 0.1235
    assert round_tick(60123.37, "0.1") == 60123.4


def test_settings_validation():
    with pytest.raises(ValueError):
        settings({"autosig": {"enabled": True}})
    with pytest.raises(ValueError):
        settings({"autosig": {"timeframe": "7m"}})
    assert settings({"autosig": {"webapp": {"port": 9000}}})["webapp"] == {"enabled": True, "host": "0.0.0.0", "port": 9000}


# ---------- dvigatel (soxta bozor bilan)
class FakeMarket:
    def __init__(self):
        self.c15 = bars(uptrend_with_pullback())
        self.now = self.c15[-1].close_time + 1
        self.minute = []

    def klines(self, symbol, interval, limit=300, start_ms=None):
        src = self.c15 if interval == "15m" else self.minute
        return [[c.open_time, c.open, c.high, c.low, c.close, 0, c.close_time] for c in src
                if start_ms is None or c.open_time >= start_ms][-limit:]

    def rules(self, symbol):
        return type("R", (), {"tick": "0.01"})()


def test_engine_opens_once_tracks_and_closes(tmp_path):
    m = FakeMarket()
    eng = Engine({**DEFAULTS, "symbols": ["BTCUSDT"], "channel": "@x"}, m, Store(tmp_path / "a.json"))
    out = eng.step(m.now)
    assert [a[0] for a in out] == ["new"]
    s = out[0][1]
    assert eng.step(m.now) == []                     # o'sha sham qayta signal bermaydi
    t = s["opened_at"]
    lows = [s["entry"] + 0.01] + s["targets"]          # har shamda past narx stopdan yuqori
    m.minute = [Candle(t + k * M, s["entry"], s["targets"][k] + 0.05, lows[k] + 0.01, s["targets"][k], t + k * M + M - 1)
                for k in range(3)]
    out = eng.step(t + 3 * M)
    assert [a[2]["type"] for a in out] == ["tp", "tp", "tp", "closed"]
    data = json.loads((tmp_path / "a.json").read_text())
    assert data["open"] == [] and data["closed"][0]["close_reason"] == "tp_all"
    assert data["cooldown"]["BTCUSDT"] > t
    api = payload(tmp_path / "a.json", "/api/stats")
    assert api["all"]["wins"] == 1 and api["open"] == 0
    assert payload(tmp_path / "a.json", "/api/signals")["closed"][0]["id"] == s["id"]
    assert payload(tmp_path / "a.json", "/nope") is None


def test_engine_respects_pause(tmp_path):
    m = FakeMarket()
    eng = Engine({**DEFAULTS, "symbols": ["BTCUSDT"]}, m, Store(tmp_path / "a.json"))
    eng.store.data["paused"] = True
    assert eng.step(m.now) == []
