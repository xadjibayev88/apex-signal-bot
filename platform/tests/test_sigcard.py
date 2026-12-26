"""Signal rasmi: chiziladi, premium darajalarni ochmaydi, xatoda matnga qaytadi, har til uchun bir marta yuklanadi."""
import io
import re
import time
import urllib.error
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as N

import pytest

from app import auth as au
from app import sigcard as c
from app.autosig import service, telegram

NOW = int(time.time() * 1000) // 900_000 * 900_000
ROWS = [[NOW - (119 - i) * 900_000, 100 + i * .1, 101 + i * .1, 99 + i * .1, 100.2 + i * .1, 5 + i] for i in range(120)]


def sig(**k):
    ago = lambda m: datetime.now(timezone.utc) - timedelta(minutes=m)      # noqa: E731
    return N(**{**dict(id=7, symbol="SOLUSDT", side="LONG", leverage=10, entry=111.0, stop=108.0, targets=[113.0, 116.0], premium=False, status="open",
                       result_pct=0.0, note="", created=ago(45), closed=None), **k})


@pytest.mark.parametrize("s,closed,words", [
    (sig(), False, ["Kirish", "LONG 10x", "TP2", "1 : 1.7", "Moliyaviy maslahat emas"]),
    (sig(side="SHORT", stop=114.0, targets=[109.0, 107.0]), False, ["SHORT 10x", "+18.0%", "+36.0%", "−27.0%"]),   # foizlar yelka bilan
    (sig(leverage=50), False, ["LONG 50x", "+90.1%", "+225%", "−135%"]),
    (sig(status="tp2", result_pct=45.0, closed=datetime.now(timezone.utc)), True, ["+45.0%", "Barcha targetlar olindi", "45 daqiqa"]),
    (sig(status="stopped", result_pct=-27.0, closed=datetime.now(timezone.utc)), True, ["−27.0%", "Stop urildi"]),
])
def test_card_draws_levels_and_result(s, closed, words):
    x = re.sub(r"base64,[^\"]+", "", c.svg(s, ROWS, "uz", closed))              # rasm ma'lumotida har xil harf uchraydi
    assert all(w in x for w in words) and "nan" not in x.lower()
    b = c.make(s, "uz", closed, klines=lambda *a: ROWS)
    assert b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) > 40_000


def test_unknown_coin_and_naive_dates():
    s = sig(symbol="1000<B>USDT", created=datetime.now(timezone.utc).replace(tzinfo=None))
    assert "&lt;" in c.svg(s, ROWS, "de") and c.make(s, "ru", klines=lambda *a: ROWS)


def test_no_card_for_premium_errors_or_switch(monkeypatch):
    ok = lambda *a: ROWS                                                    # noqa: E731
    assert c.make(sig(premium=True), klines=ok) is None                      # darajalar oshkor bo'lmaydi
    assert c.make(sig(targets=[]), klines=ok) is None
    assert c.make(sig(), klines=lambda *a: (_ for _ in ()).throw(OSError("down"))) is None
    monkeypatch.setenv("SIGNAL_CARDS", "0")
    assert c.make(sig(), klines=ok) is None


def test_price_labels_do_not_overlap():
    t = [[500.0, 1], [505.0, 2], [507.0, 3], [860.0, 4]]
    c._spread(t, 50, 276, 868)
    assert all(b[0] - a[0] >= 49 for a, b in zip(t, t[1:]))


def _err(code):
    return urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b'{"description":"x"}'))


def test_channel_falls_back_to_text(monkeypatch):
    monkeypatch.setenv("TELEGRAM_CHANNEL", "@k")
    monkeypatch.setenv("LOGIN_BOT_TOKEN", "1:a")
    monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
    telegram._state["until"] = 0
    sent = []
    monkeypatch.setattr(telegram, "_call", lambda t, m, b: sent.append((m, b)) or {"message_id": 5})
    monkeypatch.setattr(telegram, "_call_photo", lambda t, blob, b: sent.append(("photo", b)) or {"message_id": 9})
    assert telegram.send("matn", 3, photo=b"x") == 9 and sent[-1][1]["reply_parameters"]["message_id"] == 3
    assert telegram.send("m" * 1100, photo=b"x") == 5 and sent[-1][0] == "sendMessage"      # izoh limiti: matn bo'lib ketadi
    monkeypatch.setattr(telegram, "_call_photo", lambda *a: (_ for _ in ()).throw(_err(400)))
    assert telegram.send("matn", photo=b"x") == 5
    got = []
    assert service._post(lambda text, reply=None: got.append(reply) or 1, "t", sig(), 4) == 1 and got == [4]      # sinov yuboruvchisiga rasm berilmaydi


def test_bot_users_get_card_once_per_language(monkeypatch):
    up, api, cards = [], [], []
    monkeypatch.setattr(au, "BOT_TOKEN", "1:a")
    monkeypatch.setattr(au, "langs_of", lambda ids: {1: "uz", 2: "uz", 3: "ru", 4: "uz"})
    monkeypatch.setattr(au.threading, "Thread", lambda target, **k: N(start=target))
    monkeypatch.setattr(au.time, "sleep", lambda *_: None)
    monkeypatch.setattr(au, "_tg_upload", lambda tok, m, f, n, blob, mime, p: up.append(p) or {"result": {"photo": [{"file_id": "s"}, {"file_id": "F%d" % len(up)}]}})

    def tg(method, **p):
        api.append((method, p["chat_id"], p.get("photo")))
        if method == "sendPhoto" and p["chat_id"] == 4:
            raise _err(403)                                                  # yangi botda Start bosmagan: matn eski bot orqali ketadi
        return {"ok": True}
    monkeypatch.setattr(au, "_tg", tg)
    au.send_many([1, 2, 3, 4], "signal", card=lambda lang: cards.append(lang) or b"png")
    assert cards == ["uz", "ru"] and [p["chat_id"] for p in up] == [1, 3] and up[0]["caption"] == "signal"
    assert api == [("sendPhoto", 2, "F1"), ("sendPhoto", 4, "F1"), ("sendMessage", 4, None)]
    api.clear()
    au.send_many([1, 2], "signal", card=lambda lang: None)
    assert [a[0] for a in api] == ["sendMessage", "sendMessage"]
