"""Ludo — 4 kishilik jonli o'yin (egasi buyrug'i, 2026-12-06).

Qoidalar Go Topic / Voilà ilovalaridagi src/shared/ludo.ts bilan bir xil (o'sha faylning Python nusxasi).
Holat server xotirasida (bitta uvicorn jarayoni), zar serverda tashlanadi, har o'zgarish SSE orqali yuboriladi.
Xona kodi, tezkor o'yin (20 soniyada odam topilmasa — ochiq «bot» belgili botlar) va botlar bilan mashq.
"""
from __future__ import annotations

import asyncio
import json
import re
import secrets
import time
from dataclasses import dataclass, field

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, StreamingResponse

# ── Qoidalar ──────────────────────────────────────────────────────────────────────────────────────
TRACK, LAST_TRACK, FINISH, BASE, START_GAP, SEATS, TOKENS = 52, 50, 56, -1, 13, 4, 4
SAFE_CELLS = (0, 8, 13, 21, 26, 34, 39, 47)


def cell_of(seat: int, p: int) -> int:
    return -1 if p < 0 or p > LAST_TRACK else (p + seat * START_GAP) % TRACK


def new_game(active: list[bool]) -> dict:
    turn = next((i for i, a in enumerate(active) if a), 0)
    return {"tokens": [[BASE] * TOKENS for _ in range(SEATS)], "active": list(active), "turn": turn,
            "dice": None, "phase": "roll", "sixes": 0, "places": []}


def can_move(p: int, d: int) -> bool:
    return d == 6 if p == BASE else p < FINISH and p + d <= FINISH


def target(p: int, d: int) -> int:
    return 0 if p == BASE else p + d


def legal_moves(st: dict) -> list[int]:
    if st["phase"] != "move" or st["dice"] is None:
        return []
    return [i for i, p in enumerate(st["tokens"][st["turn"]]) if can_move(p, st["dice"])]


def _in_game(st: dict, s: int) -> bool:
    return st["active"][s] and s not in st["places"]


def next_seat(st: dict, frm: int) -> int:
    for k in range(1, SEATS + 1):
        s = (frm + k) % SEATS
        if _in_game(st, s):
            return s
    return frm


def _pass(st: dict) -> dict:
    return {**st, "turn": next_seat(st, st["turn"]), "phase": "roll", "sixes": 0}


def roll(st: dict, d: int):
    if st["phase"] != "roll" or not 1 <= d <= 6:
        return None
    seat = st["turn"]
    sixes = st["sixes"] + 1 if d == 6 else 0
    if sixes >= 3:
        return {**_pass(st), "dice": d}, {"kind": "pass", "seat": seat, "dice": d, "reason": "three-sixes"}
    nxt = {**st, "dice": d, "sixes": sixes, "phase": "move"}
    if not legal_moves(nxt):
        return {**_pass(nxt), "dice": d}, {"kind": "pass", "seat": seat, "dice": d, "reason": "no-move"}
    return nxt, {"kind": "roll", "seat": seat, "dice": d}


def move(st: dict, tok: int):
    if tok not in legal_moves(st):
        return None
    seat, d = st["turn"], st["dice"]
    frm = st["tokens"][seat][tok]
    to = target(frm, d)
    tokens = [list(r) for r in st["tokens"]]
    tokens[seat][tok] = to
    captured = []
    c = cell_of(seat, to)
    if c >= 0 and c not in SAFE_CELLS:
        for s in range(SEATS):
            if s == seat or not st["active"][s]:
                continue
            for i, q in enumerate(tokens[s]):
                if cell_of(s, q) == c:
                    captured.append({"seat": s, "tok": i, "from": q})
                    tokens[s][i] = BASE
    places = list(st["places"])
    seat_done = all(p == FINISH for p in tokens[seat])
    if seat_done:
        places.append(seat)
    left = [s for s, a in enumerate(st["active"]) if a and s not in places]
    state = {**st, "tokens": tokens, "places": places, "dice": None, "phase": "roll"}
    extra = not seat_done and (d == 6 or bool(captured) or to == FINISH)
    if len(left) <= 1:
        state = {**state, "places": places + left, "phase": "done"}
    elif extra:
        state = {**state, "sixes": st["sixes"] if d == 6 else 0}
    else:
        state = {**state, "turn": next_seat(state, seat), "sixes": 0}
    ev = {"kind": "move", "seat": seat, "dice": d, "tok": tok, "from": frm, "to": to, "captured": captured,
          "extra": extra and state["phase"] != "done"}
    return state, ev


def threatened(st: dict, seat: int, c: int) -> bool:
    if c < 0 or c in SAFE_CELLS:
        return False
    for s in range(SEATS):
        if s == seat or not _in_game(st, s):
            continue
        for q in st["tokens"][s]:
            qc = cell_of(s, q)
            if qc < 0:
                continue
            gap = (c - qc) % TRACK
            if 1 <= gap <= 6 and q + gap <= LAST_TRACK:
                return True
    return False


def bot_pick(st: dict) -> int:
    moves = legal_moves(st)
    if len(moves) <= 1:
        return moves[0] if moves else -1
    seat, d = st["turn"], st["dice"]
    best, best_score = moves[0], float("-inf")
    for tok in moves:
        frm = st["tokens"][seat][tok]
        to = target(frm, d)
        c = cell_of(seat, to)
        score = to / 10
        if to == FINISH:
            score += 100
        if frm == BASE:
            score += 45
        if to > LAST_TRACK >= frm:
            score += 30
        if c >= 0 and c not in SAFE_CELLS:
            for s in range(SEATS):
                if s != seat and st["active"][s]:
                    score += sum(60 + q / 2 for q in st["tokens"][s] if cell_of(s, q) == c)
        if c >= 0 and c in SAFE_CELLS:
            score += 15
        if frm >= 0 and threatened(st, seat, cell_of(seat, frm)):
            score += 22
        if threatened(st, seat, c):
            score -= 28
        if score > best_score:
            best, best_score = tok, score
    return best


# ── Xonalar ───────────────────────────────────────────────────────────────────────────────────────
TURN_MS, BOT_MS, QUICK_WAIT_MS, OFFLINE_MS, MISS_LIMIT, IDLE_MS = 15_000, 850, 20_000, 20_000, 2, 30 * 60_000
REACTIONS = ["👍", "😂", "😮", "😡", "🔥", "👋"]
BOT_NAMES = [("Aziz", "🦊"), ("Malika", "🐰"), ("Jasur", "🐻"), ("Nilu", "🐼"), ("Timur", "🐯"), ("Sevara", "🐨")]


def _now() -> int:
    return int(time.time() * 1000)


def _id() -> str:
    return secrets.token_urlsafe(9)


def clean_name(v) -> str:
    s = re.sub(r"[\x00-\x1f<>]", "", v).strip()[:18] if isinstance(v, str) else ""
    return s or "Mehmon"


def _av(v) -> str:
    return v.strip() if isinstance(v, str) and v.strip() and len(v) <= 8 else "🙂"


@dataclass
class Seat:
    name: str
    av: str
    bot: bool = False
    auto: bool = False
    left: bool = False
    misses: int = 0
    pid: str = field(default_factory=_id)
    token: str = field(default_factory=_id)
    queues: list = field(default_factory=list)
    gone_at: int | None = None


@dataclass
class Room:
    code: str
    open: bool
    host: int = 0
    seats: list = field(default_factory=lambda: [None] * SEATS)
    phase: str = "lobby"
    game: dict | None = None
    ev: dict | None = None
    seq: int = 0
    deadline: int = 0
    timer: asyncio.TimerHandle | None = None
    start_at: int = 0
    react: dict | None = None
    touched: int = field(default_factory=_now)


rooms: dict[str, Room] = {}
by_pid: dict[str, str] = {}


def _loop():
    try:
        return asyncio.get_running_loop()
    except RuntimeError:
        return None


def _later(ms: int, fn):
    loop = _loop()
    return loop.call_later(ms / 1000, fn) if loop else None


def _new_code() -> str:
    for _ in range(50):
        c = str(secrets.randbelow(9000) + 1000)
        if c not in rooms:
            return c
    return str(secrets.randbelow(90000) + 10000)


def _human(name, av) -> Seat:
    return Seat(name=clean_name(name), av=_av(av), gone_at=_now())


def _bot(r: Room) -> Seat:
    used = {s.name for s in r.seats if s}
    name, av = next(((n, a) for n, a in BOT_NAMES if n not in used), ("Bot", "🤖"))
    return Seat(name=name, av=av, bot=True, auto=True)


def _make_room(open_: bool) -> Room:
    r = Room(code=_new_code(), open=open_)
    rooms[r.code] = r
    return r


def _humans(r: Room) -> list[Seat]:
    return [s for s in r.seats if s and not s.bot and not s.left]


def _seat_in(r: Room, s: Seat) -> int:
    i = r.seats.index(None)
    r.seats[i] = s
    by_pid[s.pid] = r.code
    return i


def view(r: Room, you: int) -> dict:
    return {
        "code": r.code, "open": r.open, "phase": r.phase, "host": r.host, "you": you, "seq": r.seq,
        "seats": [None if not s else {"name": s.name, "av": s.av, "bot": s.bot, "auto": s.auto and not s.bot,
                                      "online": s.bot or bool(s.queues), "left": s.left} for s in r.seats],
        "game": r.game, "ev": r.ev, "left": max(0, r.deadline - _now()) if r.deadline else 0, "turnMs": TURN_MS,
        "startIn": max(0, r.start_at - _now()) if r.start_at else 0, "react": r.react,
    }


def push(r: Room):
    r.seq += 1
    r.touched = _now()
    for i, s in enumerate(r.seats):
        if s and s.queues:
            data = json.dumps(view(r, i), ensure_ascii=False)
            for q in s.queues:
                q.put_nowait(data)


def _clear(r: Room):
    if r.timer:
        r.timer.cancel()
    r.timer = None


def _drop(r: Room):
    _clear(r)
    for s in r.seats:
        if s:
            by_pid.pop(s.pid, None)
            for q in s.queues:
                q.put_nowait(None)
    rooms.pop(r.code, None)


def _schedule(r: Room):
    _clear(r)
    r.deadline = 0
    if r.phase != "play" or not r.game or r.game["phase"] == "done":
        return
    seat = r.seats[r.game["turn"]]
    if not seat or seat.auto:
        wait = BOT_MS if r.game["phase"] == "move" else BOT_MS + (500 if r.ev and r.ev["kind"] == "move" else 250)
        r.timer = _later(wait, lambda: _act(r, False))
    else:
        r.deadline = _now() + TURN_MS
        r.timer = _later(TURN_MS, lambda: _act(r, True))


def _apply(r: Room, res) -> bool:
    if not res:
        return False
    r.game, r.ev = res
    if r.game["phase"] == "done":
        r.phase = "done"
    _schedule(r)
    push(r)
    return True


def _dice() -> int:
    return secrets.randbelow(6) + 1


def _act(r: Room, timeout: bool):
    r.timer = None
    if not r.game or r.phase != "play" or r.code not in rooms:
        return
    seat = r.seats[r.game["turn"]]
    if timeout and seat and not seat.auto:
        seat.misses += 1
        if seat.misses >= MISS_LIMIT:
            seat.auto = True
    if r.game["phase"] == "roll":
        _apply(r, roll(r.game, _dice()))
    else:
        _apply(r, move(r.game, bot_pick(r.game)))


def _begin(r: Room):
    r.start_at = 0
    r.phase = "play"
    r.ev = None
    r.game = new_game([bool(s) for s in r.seats])
    order = [i for i, s in enumerate(r.seats) if s]
    r.game["turn"] = order[secrets.randbelow(len(order))]
    _schedule(r)
    push(r)


def _fill_bots(r: Room):
    while None in r.seats:
        _seat_in(r, _bot(r))


def _joined(s: Seat, r: Room, seat: int) -> dict:
    return {"pid": s.pid, "token": s.token, "code": r.code, "seat": seat}


def create(name=None, av=None, bots=False) -> dict:
    r = _make_room(False)
    s = _human(name, av)
    seat = _seat_in(r, s)
    if bots:
        _fill_bots(r)
        _begin(r)
    return _joined(s, r, seat)


def join(code, name=None, av=None) -> dict:
    r = rooms.get(code.strip() if isinstance(code, str) else "")
    if not r:
        return {"error": "Bunday xona topilmadi"}
    if r.phase != "lobby":
        return {"error": "Bu xonada o'yin allaqachon boshlangan"}
    if None not in r.seats:
        return {"error": "Xona to'la (4/4)"}
    s = _human(name, av)
    seat = _seat_in(r, s)
    push(r)
    return _joined(s, r, seat)


def quick(name=None, av=None) -> dict:
    r = next((x for x in rooms.values() if x.open and x.phase == "lobby" and None in x.seats), None)
    if not r:
        r = _make_room(True)
        room = r
        room.start_at = _now() + QUICK_WAIT_MS

        def go():
            room.timer = None
            if room.phase == "lobby" and room.code in rooms:
                _fill_bots(room)
                _begin(room)
        room.timer = _later(QUICK_WAIT_MS, go)
    s = _human(name, av)
    seat = _seat_in(r, s)
    if None not in r.seats:
        _clear(r)
        _begin(r)
    else:
        push(r)
    return _joined(s, r, seat)


def _auth(pid, token):
    if not isinstance(pid, str) or not isinstance(token, str):
        return None
    r = rooms.get(by_pid.get(pid, ""))
    if not r:
        return None
    for i, s in enumerate(r.seats):
        if s and s.pid == pid:
            return (r, s, i) if secrets.compare_digest(s.token, token) and not s.left else None
    return None


def _wake(s: Seat):
    s.auto = False
    s.misses = 0


def do_roll(pid, token) -> bool:
    a = _auth(pid, token)
    if not a:
        return False
    r, s, i = a
    if r.phase != "play" or not r.game or r.game["turn"] != i or r.game["phase"] != "roll":
        return False
    _wake(s)
    return _apply(r, roll(r.game, _dice()))


def do_move(pid, token, tok) -> bool:
    a = _auth(pid, token)
    if not a or not isinstance(tok, int) or isinstance(tok, bool):
        return False
    r, s, i = a
    if r.phase != "play" or not r.game or r.game["turn"] != i or tok not in legal_moves(r.game):
        return False
    _wake(s)
    return _apply(r, move(r.game, tok))


def add_bot(pid, token) -> bool:
    a = _auth(pid, token)
    if not a or a[0].phase != "lobby" or a[0].host != a[2] or None not in a[0].seats:
        return False
    _seat_in(a[0], _bot(a[0]))
    push(a[0])
    return True


def kick_bot(pid, token, seat) -> bool:
    a = _auth(pid, token)
    if not a or a[0].phase != "lobby" or a[0].host != a[2] or not isinstance(seat, int) or not 0 <= seat < SEATS:
        return False
    r = a[0]
    s = r.seats[seat]
    if not s or not s.bot:
        return False
    by_pid.pop(s.pid, None)
    r.seats[seat] = None
    push(r)
    return True


def start(pid, token):
    a = _auth(pid, token)
    if not a or a[0].phase != "lobby" or a[0].host != a[2]:
        return False
    r = a[0]
    if sum(1 for s in r.seats if s) < 2:
        return "Kamida 2 o'yinchi kerak — do'stingizni chaqiring yoki bot qo'shing"
    _clear(r)
    _begin(r)
    return True


def rematch(pid, token) -> bool:
    a = _auth(pid, token)
    if not a or a[0].phase != "done" or a[0].host != a[2]:
        return False
    r = a[0]
    seats = []
    for s in r.seats:
        if s and s.left:
            by_pid.pop(s.pid, None)
        if s and not s.left:
            s.auto, s.misses = s.bot, 0
            seats.append(s)
        else:
            seats.append(None)
    r.seats, r.phase, r.game, r.ev = seats, "lobby", None, None
    push(r)
    return True


def react(pid, token, e) -> bool:
    a = _auth(pid, token)
    if not a or not isinstance(e, int) or not 0 <= e < len(REACTIONS):
        return False
    r, _, i = a
    now = _now()
    if r.react and r.react["seat"] == i and now - r.react["n"] < 1200:
        return False
    r.react = {"seat": i, "e": REACTIONS[e], "n": now}
    push(r)
    return True


def _vacate(r: Room, i: int):
    s = r.seats[i]
    if not s:
        return
    if r.phase == "lobby":
        by_pid.pop(s.pid, None)
        r.seats[i] = None
    else:
        s.left = True
        s.auto = True
        for q in s.queues:
            q.put_nowait(None)
        s.queues.clear()
    if not _humans(r):
        _drop(r)
        return
    if r.host == i:
        r.host = next((k for k, x in enumerate(r.seats) if x and not x.bot and not x.left), 0)
    if r.phase == "play" and r.game and r.game["turn"] == i:
        _schedule(r)
    push(r)


def leave(pid, token) -> bool:
    a = _auth(pid, token)
    if not a:
        return False
    _vacate(a[0], a[2])
    return True


def sweep(now: int | None = None):
    now = now or _now()
    for r in list(rooms.values()):
        if now - r.touched > IDLE_MS:
            _drop(r)
            continue
        for i, s in enumerate(r.seats):
            if not s or s.bot or s.left or s.queues or s.gone_at is None or now - s.gone_at < OFFLINE_MS:
                continue
            if r.phase == "lobby":
                _vacate(r, i)
            elif not s.auto:
                s.auto = True
                if r.game and r.game["turn"] == i:
                    _schedule(r)
                push(r)
        if r.code in rooms and r.phase != "lobby" and all(
                not s.queues and s.gone_at is not None and now - s.gone_at > 5 * 60_000 for s in _humans(r)):
            _drop(r)


async def _sweeper():
    while True:
        await asyncio.sleep(5)
        try:
            sweep()
        except Exception:  # noqa: BLE001 — tozalovchi hech qachon to'xtamasin
            pass


_sweep_task: asyncio.Task | None = None


def _ensure_sweeper():
    global _sweep_task
    if _sweep_task is None or _sweep_task.done():
        _sweep_task = asyncio.get_running_loop().create_task(_sweeper())


# ── HTTP ──────────────────────────────────────────────────────────────────────────────────────────
router = APIRouter(prefix="/api/ludo")
_hits: dict[str, list[float]] = {}


def _limited(ip: str) -> bool:
    now = time.time()
    h = [t for t in _hits.get(ip, []) if now - t < 60]
    h.append(now)
    _hits[ip] = h
    if len(_hits) > 5000:
        _hits.clear()
    return len(h) > 12


async def _body(request: Request) -> dict:
    try:
        b = await request.json()
        return b if isinstance(b, dict) else {}
    except ValueError:
        return {}


def _origin_ok(request: Request) -> bool:
    origin = request.headers.get("origin")
    host = request.headers.get("host")
    if not origin or not host:
        return True
    return re.sub(r"^https?://", "", origin) == host


@router.post("/join")
async def ludo_join(request: Request):
    if not _origin_ok(request):
        return JSONResponse({"message": "origin"}, status_code=403)
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "")
    if _limited(ip):
        return JSONResponse({"message": "Juda ko'p urinish, bir daqiqadan keyin qayta urining"}, status_code=429)
    _ensure_sweeper()
    b = await _body(request)
    name = b.get("name")
    try:
        from . import main as M
        uid = request.session.get("uid")
        if uid:
            with M.Session() as s:
                u = s.get(M.User, uid)
                if u and u.name:
                    name = u.name
    except Exception:  # noqa: BLE001 — ism ixtiyoriy
        pass
    mode = b.get("mode")
    if mode == "quick":
        r = quick(name, b.get("av"))
    elif mode == "bots":
        r = create(name, b.get("av"), bots=True)
    elif mode == "create":
        r = create(name, b.get("av"))
    else:
        r = join(b.get("code"), name, b.get("av"))
    if "error" in r:
        return JSONResponse({"message": r["error"]}, status_code=404)
    return r


@router.get("/events")
async def ludo_events(request: Request, pid: str = "", token: str = ""):
    a = _auth(pid, token)
    if not a:
        return JSONResponse({"message": "o'yin topilmadi"}, status_code=404)
    r, s, _ = a
    q: asyncio.Queue = asyncio.Queue()
    for old in s.queues:
        old.put_nowait(None)
    s.queues[:] = [q]
    s.gone_at = None
    push(r)

    async def gen():
        try:
            yield "retry: 1500\n\n"
            while True:
                try:
                    data = await asyncio.wait_for(q.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
                    continue
                if data is None:
                    break
                yield f"data: {data}\n\n"
        finally:
            if q in s.queues:
                s.queues.remove(q)
                if not s.queues:
                    s.gone_at = _now()
                    if r.code in rooms:
                        push(r)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"cache-control": "no-store", "x-accel-buffering": "no",
                                      "content-encoding": "identity"})  # GZip oqimni ushlab qolmasin


@router.post("/act")
async def ludo_act(request: Request):
    if not _origin_ok(request):
        return JSONResponse({"ok": False}, status_code=403)
    b = await _body(request)
    a, pid, token, v = b.get("a"), b.get("pid"), b.get("token"), b.get("v")
    fn = {"roll": lambda: do_roll(pid, token), "move": lambda: do_move(pid, token, v),
          "bot": lambda: add_bot(pid, token), "kick": lambda: kick_bot(pid, token, v),
          "start": lambda: start(pid, token), "rematch": lambda: rematch(pid, token),
          "react": lambda: react(pid, token, v), "leave": lambda: leave(pid, token)}.get(a)
    res = fn() if fn else False
    return {"ok": False, "message": res} if isinstance(res, str) else {"ok": bool(res)}


def _reset():
    for r in list(rooms.values()):
        _drop(r)
