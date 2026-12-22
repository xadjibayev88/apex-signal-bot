"""Umumiy chat: faqat kirganlar yozadi, shaxsiy ma'lumot chiqmaydi, firibgarlik matni o'tmaydi, admin nazorati."""
import sys
from datetime import timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/c.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main  # isort: skip
    from app import chat
    monkeypatch.setattr(chat, "GAP_SEC", 0)

    def user(name):
        cl = TestClient(main.app)
        assert cl.post("/api/auth/register", json={"email": f"{name}@mail.uz", "password": "12345678", "name": f"Real {name}"}).status_code == 200
        return cl
    with TestClient(main.app):
        yield user, chat, main


def say(cl, text, **kw):
    return cl.post("/api/chat", json={"text": text, **kw})


def test_guest_has_no_access(c):
    from fastapi.testclient import TestClient
    g = TestClient(c[2].app)
    for r in (g.get("/api/chat/feed"), g.get("/api/chat/unread"), say(g, "salom"), g.post("/api/chat/join", json={"nick": "Ali"}),
              g.delete("/api/chat/1"), g.post("/api/chat/1/report")):
        assert r.status_code == 401


def test_talk_and_privacy(c):
    user, *_ = c
    admin, ali, vali = user("admin"), user("ali"), user("vali")
    assert say(ali, "salom").status_code == 403                       # avval taxallus
    assert ali.post("/api/chat/join", json={"nick": "Ali 7"}).status_code == 200
    assert vali.post("/api/chat/join", json={"nick": "аli 7"}).status_code == 409    # kirillcha «а» bilan nusxa
    assert vali.post("/api/chat/join", json={"nick": "Vali"}).status_code == 200
    m = say(ali, "Salom hammaga").json()
    assert vali.get("/api/chat/unread").json()["n"] == 1 and ali.get("/api/chat/unread").json()["n"] == 0
    r = say(vali, "Salom Ali", reply=m["id"]).json()
    assert r["reply"] == {"nick": "Ali 7", "text": "Salom hammaga"}
    raw = admin.get("/api/chat/feed")
    assert "mail.uz" not in raw.text and "Real" not in raw.text
    d = vali.get(f"/api/chat/feed?after={r['id']}").json()
    assert [x["mine"] for x in d["messages"]] == [False, True] and d["here"] == ["Ali 7", "Vali"] or d["here"] == ["Vali"]
    assert vali.get(f"/api/chat/unread?after={r['id']}").json()["n"] == 0


@pytest.mark.parametrize("nick", ["a", "x" * 21, "Admin", "АDMIN", "Аpex", "Supp0rt", "B1nance", "Te1egram", "evil.com", "@ali", "   ", "a\u202eb!"])
def test_bad_nick(c, nick):
    assert c[0]("u").post("/api/chat/join", json={"nick": nick}).status_code == 400


def test_blocked_and_allowed_text(c):
    user, chat, _ = c
    for t in ("kir t.me/x", "https://a.b", "bonus.com ga kir", "yoz @scam_bot", "+998 90 123 45 67", "90 123 45 67", "8600 1234 1234 1234",
              "T" + "9a" * 16 + "b", "0x" + "ab" * 20, "k" * 64, "b\u200bonus.c\u200bom", "ｂonus．com"):
        assert chat.text_problem(chat.clean(t, 500)), t
    for t in ("BTC 86000 dan 87500 gacha chiqdi", "0.000012345 da oldim", "kirish 85 900, stop 84 600", "TP1: 122, TP2: 120.5", "10x bilan 100$", "Qani, ketdik!!! 🚀", "90 000 bo'ladi"):
        assert chat.text_problem(chat.clean(t, 500)) is None, t
    assert chat.clean("a\n\n\n\nb \u202e c\x00", 500) == "a\n\nb c"
    u = user("u")
    u.post("/api/chat/join", json={"nick": "Uchqun"})
    assert say(u, "").status_code == 400 and say(u, "x" * 501).status_code == 400 and say(u, None).status_code == 400
    assert say(u, "<b>salom</b>", reply="x").json()["text"] == "<b>salom</b>"      # matn o'zgarmaydi, ilova uni matn sifatida chizadi


def test_rate_limits(c, monkeypatch):
    user, chat, _ = c
    u = user("u")
    u.post("/api/chat/join", json={"nick": "Uchqun"})
    assert say(u, "bir xil uzun xabar").status_code == 200
    assert say(u, "Bir xil uzun xabar").status_code == 409
    for i in range(chat.PER_MIN - 1):
        assert say(u, f"xabar {i}").status_code == 200
    assert say(u, "yana").status_code == 429


def test_moderation(c):
    user, chat, main = c
    admin, ali = user("admin"), user("ali")
    others = [user(f"o{i}") for i in range(3)]
    with main.Session() as s:
        s.get(main.User, 1).is_admin = True
        s.commit()
    ali.post("/api/chat/join", json={"nick": "Ali"})
    for i, o in enumerate(others):
        o.post("/api/chat/join", json={"nick": f"Odam {'abc'[i]}"})
    m = say(ali, "yomon gap").json()["id"]
    assert ali.post(f"/api/chat/{m}/report").status_code == 404 and others[0].delete(f"/api/chat/{m}").status_code == 404
    assert others[0].post(f"/api/chat/{m}/mute", json={}).status_code == 403
    for _ in range(3):
        assert others[0].post(f"/api/chat/{m}/report").json() == {"ok": True}      # bir kishining takror shikoyati 1 ta
    assert admin.get("/api/chat/feed").json()["messages"][0]["reports"] == 1
    assert "reports" not in others[0].get("/api/chat/feed").json()["messages"][0]
    others[1].post(f"/api/chat/{m}/report")
    others[2].post(f"/api/chat/{m}/report")
    assert m in ali.get(f"/api/chat/feed?after={m}").json()["gone"] and ali.get("/api/chat/feed").json()["messages"] == []
    m2 = say(ali, "yana").json()["id"]
    assert admin.post(f"/api/chat/{m2}/mute", json={"hours": 24}).status_code == 200
    assert say(ali, "gapirolmayman").status_code == 403 and ali.get("/api/chat/feed").json()["mutedUntil"]
    admin.post(f"/api/chat/{m2}/mute", json={"hours": 0})
    m3 = say(ali, "rahmat").json()["id"]
    assert ali.delete(f"/api/chat/{m3}").status_code == 200 and admin.delete(f"/api/chat/{m2}").status_code == 200
    assert ali.delete(f"/api/chat/{m3}").status_code == 404


def test_history_pages(c):
    user, chat, main = c
    u = user("u")
    u.post("/api/chat/join", json={"nick": "Uchqun"})
    with main.Session() as s:
        t = chat._now() - timedelta(hours=1)
        s.add_all([chat.ChatMessage(user_id=1, text=f"m{i}", created=t + timedelta(seconds=i)) for i in range(120)])
        s.commit()
    d = u.get("/api/chat/feed").json()
    assert len(d["messages"]) == 50 and d["more"] and d["messages"][-1]["text"] == "m119"
    d = u.get(f"/api/chat/feed?before={d['messages'][0]['id']}").json()
    assert d["messages"][-1]["text"] == "m69" and "here" not in d
    assert not u.get(f"/api/chat/feed?before={d['messages'][0]['id']}").json()["more"]


def test_pin_lock_covers_chat(c):
    _, _, main = c
    from app import applock
    assert not applock._is_open("/api/chat/feed") and not applock._is_open("/api/chat")
    assert "/api/chat/feed" in applock.QUIET and "/api/chat" not in applock.QUIET
