"""Ludo qoidalari va xonalari (Go Topic'dagi server/ludo.test.ts bilan bir xil holatlar)."""
import random

from app import ludo as L


def with_tokens(st, seat, toks):
    return {**st, "tokens": [list(toks) if i == seat else r for i, r in enumerate(st["tokens"])]}


ALL = [True] * 4


def test_six_leaves_base_and_gives_extra_turn():
    g = L.new_game(ALL)
    st, ev = L.roll(g, 3)
    assert ev["kind"] == "pass" and st["turn"] == 1
    st, ev = L.roll(g, 6)
    assert L.legal_moves(st) == [0, 1, 2, 3]
    st, ev = L.move(st, 0)
    assert st["tokens"][0][0] == 0 and ev["extra"] and st["turn"] == 0


def test_three_sixes_burn_turn():
    g = with_tokens(L.new_game(ALL), 0, [5, -1, -1, -1])
    g = L.move(L.roll(g, 6)[0], 0)[0]
    g = L.move(L.roll(g, 6)[0], 0)[0]
    st, ev = L.roll(g, 6)
    assert ev["reason"] == "three-sixes" and st["turn"] == 1


def test_capture_but_not_on_safe():
    g = with_tokens(with_tokens(L.new_game(ALL), 0, [2, -1, -1, -1]), 1, [44, -1, -1, -1])
    st, ev = L.move(L.roll(g, 3)[0], 0)
    assert ev["captured"] == [{"seat": 1, "tok": 0, "from": 44}] and st["tokens"][1][0] == -1
    h = with_tokens(with_tokens(L.new_game(ALL), 0, [5, -1, -1, -1]), 1, [47, -1, -1, -1])
    st, ev = L.move(L.roll(h, 3)[0], 0)
    assert ev["captured"] == [] and st["tokens"][1][0] == 47


def test_exact_finish_and_end():
    g = with_tokens(L.new_game([True, False, True, False]), 0, [55, 56, 56, 56])
    assert L.roll(g, 2)[1]["kind"] == "pass"
    st, _ = L.move(L.roll(g, 1)[0], 0)
    assert st["phase"] == "done" and st["places"] == [0, 2]


def test_bots_finish_full_game():
    rnd = random.Random(7)
    g = L.new_game(ALL)
    for _ in range(20000):
        if g["phase"] == "done":
            break
        g = L.roll(g, rnd.randint(1, 6))[0] if g["phase"] == "roll" else L.move(g, L.bot_pick(g))[0]
    assert g["phase"] == "done" and sorted(g["places"]) == [0, 1, 2, 3]


def test_rooms_create_join_start():
    L._reset()
    h = L.create("Ali")
    g = L.join(h["code"], "Vali")
    assert g["seat"] == 1
    assert L.start(g["pid"], g["token"]) is False
    assert L.add_bot(h["pid"], h["token"])
    assert L.start(h["pid"], h["token"]) is True
    r = L.rooms[h["code"]]
    assert r.phase == "play" and r.game["active"] == [True, True, True, False]
    assert "error" in L.join(h["code"])
    r.game["turn"] = 0
    mine, other = h, g
    assert not L.do_roll(other["pid"], other["token"])
    assert L.do_roll(mine["pid"], mine["token"])
    L._reset()


def test_quick_and_http(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    L._reset()
    c = TestClient(app)
    r = c.post("/api/ludo/join", json={"mode": "create", "name": "Ali"})
    assert r.status_code == 200
    j = r.json()
    assert c.post("/api/ludo/act", json={"a": "start", "pid": j["pid"], "token": j["token"]}).json()["ok"] is False
    assert c.post("/api/ludo/act", json={"a": "bot", "pid": j["pid"], "token": j["token"]}).json()["ok"] is True
    assert c.post("/api/ludo/join", json={"code": "0000"}).status_code == 404
    L._reset()
