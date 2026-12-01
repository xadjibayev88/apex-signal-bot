import pytest

from app import manual as mn
from app import engine as eng

MSG = """🟢 $FIGHT -> LONG
❇️Kirish nuqtasi : 0.0215525
✅Take Profit:
0.022506
0.023459
0.024412
🛑Stop Loss: 0.020599"""


def test_parse_owner_format():
    p = mn.parse(MSG)
    assert (p.symbol, p.side, p.entry, p.stop) == ("FIGHTUSDT", "LONG", 0.0215525, 0.020599)
    assert p.targets == [0.022506, 0.023459, 0.024412]
    assert mn.looks_like_signal(MSG)


def test_old_mode_keeps_20x_unless_liquidation():
    pl = mn.plan(mn.parse(MSG), 0.0215525, 0.0000001, 20)
    assert pl.leverage == 20 and not pl.fixes
    pl2 = mn.plan(mn.parse(MSG), 0.0217, 0.000001, 20)          # 5.1% x 20 > 89% -> liquidation risk
    assert pl2.leverage == 17 and pl2.fixes
    ex = mn.sizing_example(pl)
    assert abs(ex["margin"] - 10.0) < 1e-9 and abs(ex["notional"] - 200.0) < 1e-9


def test_plan_picks_safe_leverage_and_keeps_levels(monkeypatch):
    monkeypatch.setattr(mn, "RISK_PCT", 2.0)
    pl = mn.plan(mn.parse(MSG), 0.02156, 0.000001, 20)
    assert pl.leverage == 11                      # 4.46% stop -> 0.5/0.0446 = 11x, not 20x
    assert pl.stop_pct * pl.leverage / 100 <= mn.SAFE_LOSS
    assert pl.targets == [0.022506, 0.023459, 0.024412] and pl.stop == 0.020599
    eng.validate(pl.side, pl.price, pl.stop, list(pl.targets), pl.leverage)


def test_plan_sorts_targets_and_rejects_stale():
    p = mn.parse(MSG.replace("0.022506\n0.023459", "0.023459\n0.022506"))
    assert mn.plan(p, 0.02156, None, 20).targets == [0.022506, 0.023459, 0.024412]
    with pytest.raises(mn.ManualError):
        mn.plan(mn.parse(MSG), 0.0226, None, 20)     # past TP1
    with pytest.raises(mn.ManualError):
        mn.plan(mn.parse(MSG), 0.0205, None, 20)     # below stop
    with pytest.raises(mn.ManualError):
        mn.plan(mn.parse(MSG.replace("LONG", "SHORT")), 0.02156, None, 20)


def test_risk_sizing_loses_risk_pct_at_stop(monkeypatch):
    monkeypatch.setattr(mn, "RISK_PCT", 2.0)
    m = eng.risk_margin(100, 2, 0.02156, 0.020599, 11)
    loss = m * 11 * abs(0.02156 - 0.020599) / 0.02156
    assert abs(loss - 2.0) < 1e-6
    ex = mn.sizing_example(mn.plan(mn.parse(MSG), 0.02156, None, 20), 100.0, 2.0)
    assert abs(ex["loss"] - 2.0) < 1e-6 and len(ex["gains"]) == 3


def test_admin_signal_message_routes_to_hook(monkeypatch):
    from app import auth as au
    monkeypatch.setattr(au, "is_admin_tg", lambda i: i == 900)
    monkeypatch.setattr(au, "on_admin_signal", lambda i, t: ("preview", {"inline_keyboard": []}))
    sent = []
    au.handle_update({"message": {"message_id": 1, "chat": {"id": 900, "type": "private"}, "from": {"id": 900}, "text": MSG}},
                     lambda m, **kw: sent.append((m, kw)) or {"ok": True})
    assert sent and sent[0][1]["text"] == "preview"
