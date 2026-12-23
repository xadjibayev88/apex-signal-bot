"""Eski botdan yangi botga o'tish: imzo, zaxira yuborish va yo'naltirish."""
import hashlib, hmac, io, json, time, urllib.error, urllib.parse

import pytest

from app import auth as au


@pytest.fixture(autouse=True)
def two_bots(monkeypatch):
    monkeypatch.setattr(au, "BOT_TOKEN", "1:NEW")
    monkeypatch.setattr(au, "OLD_BOT_TOKEN", "2:OLD")
    monkeypatch.setattr(au, "BOT_USERNAME", "Apexory_bot")


def _init(token):
    p = {"auth_date": str(int(time.time())), "user": json.dumps({"id": 7, "first_name": "A"})}
    sec = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    p["hash"] = hmac.new(sec, "\n".join(f"{k}={p[k]}" for k in sorted(p)).encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(p)


def test_both_bots_sign_in_but_not_a_stranger():
    assert au.verify_telegram_webapp(_init("1:NEW"))["id"] == 7
    assert au.verify_telegram_webapp(_init("2:OLD"))["id"] == 7
    assert au.verify_telegram_webapp(_init("3:OTHER")) is None


def _http(calls, code, desc):
    def f(url, data=None, timeout=0):
        calls.append((url, data))
        if "1:NEW" in url:
            raise urllib.error.HTTPError(url, code, "x", {}, io.BytesIO(json.dumps({"description": desc}).encode()))
        return {"ok": True}
    return f


def test_message_falls_back_to_old_bot_with_link(monkeypatch):
    calls = []
    monkeypatch.setattr(au, "_http_json", _http(calls, 400, "Bad Request: chat not found"))
    au._tg("sendMessage", chat_id=7, text="signal", reply_markup={"inline_keyboard": [[{"text": "a", "url": "b"}]]})
    assert "2:OLD" in calls[1][0]
    kb = json.loads(calls[1][1]["reply_markup"])["inline_keyboard"]
    assert kb[0][0]["text"] == "a" and kb[1][0]["url"].startswith("https://t.me/Apexory_bot")


def test_blocked_user_is_left_alone(monkeypatch):
    calls = []
    monkeypatch.setattr(au, "_http_json", _http(calls, 403, "Forbidden: bot was blocked by the user"))
    with pytest.raises(urllib.error.HTTPError):
        au._tg("sendMessage", chat_id=7, text="signal")
    assert len(calls) == 1


def test_old_bot_redirects_but_keeps_stop(monkeypatch):
    sent, handled = [], []
    monkeypatch.setattr(au, "_tg", lambda m, **k: sent.append(k) or {"ok": True})
    monkeypatch.setattr(au, "handle_update", handled.append)
    monkeypatch.setattr(au, "is_admin_tg", lambda i: i == 1)
    msg = lambda uid, t: {"message": {"from": {"id": uid, "language_code": "uz"}, "chat": {"id": uid, "type": "private"}, "text": t}}
    au.handle_old_update(msg(7, "/start"))
    assert "@Apexory_bot" in sent[0]["text"] and "ko'chdik" in sent[0]["text"]
    for u in (msg(7, "/stop"), msg(1, "salom"), {"callback_query": {"id": "1"}}):
        au.handle_old_update(u)
    assert len(handled) == 3 and len(sent) == 1


def test_setup_survives_one_dropped_connection(monkeypatch):
    seen, drop = [], iter([ConnectionResetError(104, "reset")])

    def tg(method, **k):
        seen.append(method)
        if method == "setMyDescription":
            for e in drop:
                raise e
        return {"ok": True, "result": {}}
    monkeypatch.setattr(au, "_tg", tg)
    monkeypatch.setattr(au.time, "sleep", lambda s: None)
    monkeypatch.setattr(au, "PUBLIC_URL", "https://x")
    au.setup_bot()
    assert seen.count("setMyDescription") == 4 and "setChatMenuButton" in seen
