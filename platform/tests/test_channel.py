"""Kanalga yozish: ilova boti birinchi, eski token bekor bo'lsa ham xabarlar yo'qolmaydi. Telegram soxta."""
import io
import json
import urllib.error

import pytest

from app.autosig import telegram as tg


@pytest.fixture(autouse=True)
def env(monkeypatch):
    for k, v in {"LOGIN_BOT_TOKEN": "1:NEW", "TELEGRAM_BOT_TOKEN": "2:OLD", "TELEGRAM_CHANNEL": "@kanal"}.items():
        monkeypatch.setenv(k, v)
    tg._state["until"] = 0.0
    yield
    tg._state["until"] = 0.0


def _net(monkeypatch, bad):
    calls = []

    def f(req, timeout=0):
        token = req.full_url.split("/bot")[1].split("/")[0]
        calls.append(token)
        if token in bad:
            raise urllib.error.HTTPError(req.full_url, bad[token], "x", {}, io.BytesIO(json.dumps({"description": "nope"}).encode()))
        return io.BytesIO(b'{"ok":true,"result":{"message_id":5}}')
    monkeypatch.setattr(tg.urllib.request, "urlopen", f)
    return calls


def test_app_bot_posts_first(monkeypatch):
    calls = _net(monkeypatch, {"2:OLD": 401})
    assert tg.send("x") == 5 and calls == ["1:NEW"]


def test_falls_back_then_pauses(monkeypatch, caplog):
    calls = _net(monkeypatch, {"1:NEW": 403})
    assert tg.send("x") == 5 and calls == ["1:NEW", "2:OLD"]
    calls = _net(monkeypatch, {"1:NEW": 403, "2:OLD": 401})
    assert tg.send("x") is None and tg.send("x") is None and len(calls) == 2
    assert "403 nope" in caplog.text and "NEW" not in caplog.text and "OLD" not in caplog.text


def test_status_needs_post_right(monkeypatch):
    m = {"status": "administrator", "can_post_messages": False}
    monkeypatch.setattr(tg, "_call", lambda t, method, b: {"id": 1, "username": "b"} if method == "getMe" else m)
    assert tg.status()["ok"] is False
    m["can_post_messages"] = True
    assert tg.status() == {"ok": True, "bot": "b", "edit": False, "reason": ""}


def test_missed_results_are_sent_later():
    from datetime import timedelta
    from types import SimpleNamespace as NS

    from app.autosig import service as sv
    sig = NS(id=1, symbol="BTCUSDT", side="LONG", leverage=5, targets=[102, 104], stop=97, entry=100, note=sv.AUTO_MARK, status="tp1",
             created=sv.now() - timedelta(hours=2), closed=sv.now(), result_pct=10.0, premium=False)
    post = NS(signal_id=1, auto=True, tp_posted=0, closed_posted=False, msg_id=9)
    s = NS(scalars=lambda q: [post] if "signal_posts" in str(q) else [sig])
    assert sv.sync_posts(s, {"post_manual": True}, send=lambda *a: None) == 0
    assert (post.tp_posted, post.closed_posted) == (0, False)
    assert sv.sync_posts(s, {"post_manual": True}, send=lambda *a: 7) >= 2 and post.closed_posted is True


def test_repost_is_once(monkeypatch):
    from types import SimpleNamespace as NS

    from app.autosig import service as sv
    monkeypatch.setenv("REPOST_RESULTS", "74, x")
    p, state = NS(msg_id=9, tp_posted=1, closed_posted=True), {}
    s = NS(get=lambda m, k: p if m is sv.SignalPost else state.get(k), add=lambda o: state.update({o.key: o}))
    assert sv.repost_results(s) == 1 and (p.tp_posted, p.closed_posted) == (0, False)
    p.tp_posted, p.closed_posted = 1, True
    assert sv.repost_results(s) == 0 and p.closed_posted is True


def test_old_links_are_replaced_once(tmp_path, monkeypatch):
    import threading
    from contextlib import nullcontext
    from types import SimpleNamespace as NS

    from app.autosig import relink
    state, sent = {}, []
    s = NS(get=lambda m, k: state.get(k), add=lambda o: state.update({o.key: o}), commit=lambda: None)
    monkeypatch.setattr(relink, "Session", lambda: nullcontext(s))
    monkeypatch.setattr(relink, "PACE", 0)

    def call(token, method, body):
        if body["message_id"] == 926:                       # bitta xabar tahrirlanmadi: qolganlari davom etadi
            raise urllib.error.HTTPError("u", 400, "x", {}, io.BytesIO(b'{"description":"Bad Request: message can\'t be edited"}'))
        sent.append(body)
        return {}
    monkeypatch.setattr(relink.telegram, "_call", call)
    n = len(json.loads(relink.FILE.read_text("utf-8")))
    assert relink.run(threading.Event(), "https://new.app") == n - 1
    assert all("https://new.app/signals" in b["text"] and "{app}" not in b["text"] for b in sent)
    assert relink.run(threading.Event(), "https://new.app") == 0 and len(sent) == n - 1

    state.clear()
    monkeypatch.setattr(relink.telegram, "_call", lambda *a: (_ for _ in ()).throw(
        urllib.error.HTTPError("u", 400, "x", {}, io.BytesIO(b'{"description":"Bad Request: not enough rights to edit"}'))))
    assert relink.run(threading.Event(), "https://new.app") == 0 and state == {}      # huquq yo'q: to'xtaydi, keyin qayta uriniladi
