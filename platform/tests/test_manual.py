import pytest

from app import manual as mn
from app import engine as eng


@pytest.fixture(autouse=True)
def _keep_author_tp(monkeypatch):
    # Eski testlar muallif TP larini tekshiradi; TP moslash alohida testda.
    monkeypatch.setattr(mn, "FIT_TP", False)
    monkeypatch.setattr(mn, "FIXED_LEV", 0)   # qat'iy stop (20x, marjaning 50%) alohida testda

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


RU = ("📉 WLD SHORT плечо x25\n\nТочка входа: рынок (0.2211)\n\nТаргет 1: 0.2187\nТаргет 2: 0.2154\nТаргет 3: 0.2061\n\n"
      "Стоп: 0.2334\n\nМоя маржа: 20$\nБанк марафона: 222.03$")
CAP = "Открыла шорт: 20х 80$ \nСтоп: 41.30 😊"
OCR = "< LTCUSDT v\n\nTpaouk Kapta nukBugaunn\n\nNocnegHar weHa VY\n\n39.27\n\n$39.21 -0.10%\nLleHa MapKupoBku 39.29\n\nMake. 24u. 41.17\n"


def test_parse_russian_template_ignores_margin_and_bank():
    assert mn.looks_like_signal(RU)
    p = mn.parse(RU)
    assert (p.symbol, p.side, p.entry, p.targets, p.stop, p.leverage) == ("WLDUSDT", "SHORT", 0.2211, [0.2187, 0.2154, 0.2061], 0.2334, 25)
    assert mn.plan(p, 0.2210, None, 25).targets == [0.2187, 0.2154, 0.2061]


def test_parse_photo_template_targets_1_15_2_r():
    assert mn.looks_like_open(CAP) and not mn.looks_like_open("Всем привет")
    p = mn.parse_open(CAP, OCR)
    assert (p.symbol, p.side, p.entry, p.stop, p.leverage) == ("LTCUSDT", "SHORT", 39.27, 41.3, 20)
    assert p.targets == [37.24, 36.225, 35.21]   # 1R, 1.5R, 2R


@pytest.mark.parametrize("cap,ocr", [(CAP, "xira rasm 39.27"), (CAP.replace("41.30", "38.00"), OCR), (CAP.replace("41.30", "90"), OCR)])
def test_photo_template_rejects_bad_reads(cap, ocr):
    with pytest.raises(mn.ManualError):
        mn.parse_open(cap, ocr)


def test_admin_photo_routes_to_photo_hook(monkeypatch):
    from app import auth as au
    monkeypatch.setattr(au, "is_admin_tg", lambda i: i == 900)
    seen = []
    monkeypatch.setattr(au, "on_admin_signal_photo", lambda i, c, f: seen.append((c, f)) or ("photo-preview", None))
    sent = []
    au.handle_update({"message": {"message_id": 2, "chat": {"id": 900, "type": "private"}, "from": {"id": 900}, "caption": CAP,
                                  "photo": [{"file_id": "small"}, {"file_id": "big"}]}},
                     lambda m, **kw: sent.append((m, kw)) or {"ok": True})
    assert seen == [(CAP, "big")] and sent[0][1]["text"] == "photo-preview"


def test_main_photo_signal_uses_ocr(monkeypatch):
    from app import auth as au, main, ocr
    monkeypatch.setattr(main, "_is_admin_tg", lambda i: True)
    monkeypatch.setattr(au, "download_file", lambda f: b"img")
    monkeypatch.setattr(ocr, "image_text", lambda b, **k: OCR)
    got = []
    monkeypatch.setattr(main, "_preview", lambda p, note="": got.append((p, note)) or ("ok", None))
    assert main._admin_signal_photo(1, CAP, "f") == ("ok", None)
    assert got[0][0].symbol == "LTCUSDT" and "rasmdan" in got[0][1]
    monkeypatch.setattr(ocr, "image_text", lambda b, **k: "nothing")
    text, kb = main._admin_signal_photo(1, CAP, "f")
    assert "qabul qilinmadi" in text and kb is None


ALGO_OCR = ("« ALGOUSDT v aw.\n\n[pagduk Kapta nuksugaunn\n\nNocnegHaar ueHa V\n\n0. 1 1941 Makc. 244 0.13590\n\nMun. 244 0.09796\n"
            "$0.119302 +16.12% O6vem 24u(USDT) 5.17M\n\nUexa mapxuposku 0.11948 O6vem 244 (ALGO) 42.11M\n")


def test_photo_template_reads_split_price_on_shared_line():
    p = mn.parse_open("Открыла шорт: 20x 100$\nСтоп: 0.12720", ALGO_OCR)
    assert (p.symbol, p.side, p.entry, p.stop, p.leverage) == ("ALGOUSDT", "SHORT", 0.11941, 0.1272, 20)


def test_photo_template_falls_back_to_usd_and_mark_price():
    p = mn.parse_open("Открыла шорт: 20x 100$\nСтоп: 0.12720", ALGO_OCR.replace("0. 1 1941", "O.I I941"))
    assert p.entry == 0.119302


def test_small_tps_are_fitted_to_stop_distance(monkeypatch):
    monkeypatch.setattr(mn, "FIT_TP", True)
    p = mn.parse("📈 FARTCOIN LONG плечо x25\nТочка входа: рынок (0.05824)\nТаргет 1: 0.05884\nТаргет 2: 0.05967\nТаргет 3: 0.06218\nСтоп: 0.05502")
    pl = mn.plan(p, 0.05862, 0.00001, 20)
    assert pl.targets == [0.06222, 0.06402, 0.06582]   # 1R, 1.5R, 2R hozirgi narxdan
    assert any("stopga moslandi" in f for f in pl.fixes)


def test_far_author_tp_is_shortened_to_1_to_2(monkeypatch):
    monkeypatch.setattr(mn, "FIT_TP", True)
    p = mn.Parsed("BTCUSDT", "SHORT", 100.0, [99.0, 90.0, 70.0], 102.0, 10)
    assert mn.plan(p, 100.0, None, 20).targets == [98.0, 97.0, 96.0]   # 1R, 1.5R, 2R: uzoq TP lar qisqartiriladi


def test_three_tps_close_50_30_20():
    from app import engine
    assert engine.default_split(3) == [50, 30, 20]


def test_fixed_stop_20x_half_margin_and_tps_to_2r(monkeypatch):
    # egasi 2026-12-17: 20x, stop marjaning 50% i (narxdan 2.5%), TP 1R/1.5R/2R → 20$ marjada stop −10$, TP3 +20$
    monkeypatch.setattr(mn, "FIT_TP", True)
    monkeypatch.setattr(mn, "FIXED_LEV", 20)
    monkeypatch.setattr(mn, "STOP_MARGIN", 0.5)
    p = mn.Parsed("SOLUSDT", "SHORT", 100.0, [96.0, 92.0, 88.0], 105.0, 15)
    pl = mn.plan(p, 100.0, None, 20)
    assert (pl.leverage, pl.stop, pl.targets) == (20, 102.5, [97.5, 96.25, 95.0])
    ex = mn.sizing_example(pl, 200.0, 0)
    loss_on_20 = 20 * 20 * 0.025
    gain_tp3_on_20 = 20 * 20 * 0.05
    assert (loss_on_20, gain_tp3_on_20) == (10.0, 20.0) and ex["loss"] > 0


def test_preview_shows_20_usd_margin_example(monkeypatch):
    monkeypatch.setattr(mn, "FIXED_LEV", 20)
    monkeypatch.setattr(mn, "STOP_MARGIN", 0.5)
    monkeypatch.setattr(mn, "RISK_PCT", 0.0)
    monkeypatch.setattr(mn, "EXAMPLE_MARGIN", 20.0)
    monkeypatch.setattr(mn, "FIT_TP", True)
    monkeypatch.setattr(mn, "TP_R", (1.0, 1.5, 2.0))
    p = mn.Parsed("SOLUSDT", "SHORT", 100.0, [96.0, 92.0, 88.0], 105.0, 15)
    txt = mn.preview_text(mn.plan(p, 100.0, None, 20), 1)
    assert "$20 marja · 20x" in txt and "stopda: −$10.00" in txt and "+$10.00 / +$15.00 / +$20.00" in txt
