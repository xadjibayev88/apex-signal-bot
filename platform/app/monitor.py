"""Xatolar kuzatuvi va tayyorlik tekshiruvi (xalqaro beta, 2026-12-23). Tashqi xizmat kerak emas.

- Har ERROR yozuvi va ushlanmagan xato admin Telegram'iga boradi: bir xil xato soatiga bir marta, jami soatiga 10 tagacha.
- /health/ready: baza va savdo kuzatuvchisi tirikmi. Tashqi uptime tekshiruvi shu manzilni so'raydi.
- /api/client-error: ilovaning brauzerdagi xatolari. Foydalanuvchi ma'lumoti yozilmaydi.
Xabarlar yuborilishidan oldin token, kalit va parollar olib tashlanadi.
"""
from __future__ import annotations

import logging
import os
import re
import secrets
import threading
import time

from fastapi import APIRouter, Body
from fastapi.responses import JSONResponse
from sqlalchemy import text as sql

log = logging.getLogger("apex.monitor")
router = APIRouter()
STARTED = time.time()
STALE = 300                       # shuncha soniya yurak urishi bo'lmasa — kuzatuvchi to'xtagan
_beats: dict[str, float] = {}
_sent: dict[str, float] = {}
_window: dict[str, list[float]] = {}
_lock = threading.Lock()
SECRETS = (
    (re.compile(r"\b\d{8,12}:[A-Za-z0-9_-]{30,}"), "<token>"),
    (re.compile(r"(?i)((?:signature|secret|token|password|apikey|api_key|key|initdata|hash|authorization)[\"']?\s*[=:]\s*[\"']?)[^\s&\"',}]+"), r"\1<yashirin>"),
    (re.compile(r"(?i)(://[^:/@\s]+:)[^@\s]+@"), r"\1<yashirin>@"),
    (re.compile(r"\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{40,}\b"), "<yashirin>"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "<email>"),
)


def scrub(text: str) -> str:
    for rx, out in SECRETS:
        text = rx.sub(out, text)
    return text


def beat(name: str) -> None:
    _beats[name] = time.time()


def should_send(key: str, group: str = "server", cap: int = 10, now: float | None = None) -> bool:
    t = time.time() if now is None else now
    with _lock:
        if len(_sent) > 500:
            for k in [k for k, v in _sent.items() if v < t - 3600]:
                del _sent[k]
        recent = [x for x in _window.get(group, []) if x > t - 3600]
        if t - _sent.get(key, 0) < 3600 or len(recent) >= cap:
            _window[group] = recent
            return False
        _sent[key] = t
        _window[group] = [*recent, t]
        return True


def alert(text: str, key: str | None = None, group: str = "server", cap: int = 10) -> None:
    from . import auth as au
    if os.environ.get("ERROR_ALERTS", "1") == "0" or not au.BOT_TOKEN:
        return
    if not should_send(key or text[:200], group, cap):
        return

    def run():
        try:
            for cid in au.admin_chats():
                au._tg("sendMessage", chat_id=cid, text="🚨 " + scrub(text)[:1500])
        except Exception as e:  # xabar yuborilmasa ham yana ERROR yozilmaydi: aylanma bo'lmasin
            log.warning("alert yuborilmadi: %s", type(e).__name__)
    threading.Thread(target=run, daemon=True, name="alert").start()


class AlertHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        try:
            body = f"{record.name}: {record.getMessage()}"
            if record.exc_info and record.exc_info[1]:
                tb, last = record.exc_info[2], None
                while tb:
                    last, tb = tb, tb.tb_next
                at = f"{os.path.basename(last.tb_frame.f_code.co_filename)}:{last.tb_lineno}" if last else ""
                body += f"\n{type(record.exc_info[1]).__name__}: {record.exc_info[1]}\n{at}"
            alert(body, key=f"{record.name}:{record.msg}")
        except Exception:
            pass


def install() -> None:
    root = logging.getLogger()
    if not any(isinstance(h, AlertHandler) for h in root.handlers):
        h = AlertHandler(level=logging.ERROR)
        root.addHandler(h)


async def middleware(request, call_next):
    try:
        return await call_next(request)
    except Exception:
        rid = secrets.token_hex(4)
        log.exception("%s %s xato, id=%s", request.method, request.url.path, rid)
        return JSONResponse({"message": "Serverda xato. Birozdan keyin qayta urining.", "id": rid}, status_code=500)


@router.get("/health/ready")
def ready():
    from .db import Session
    checks: dict[str, bool] = {}
    try:
        with Session() as s:
            s.execute(sql("SELECT 1"))
        checks["db"] = True
    except Exception as e:
        log.warning("baza javob bermadi: %s", type(e).__name__)
        checks["db"] = False
    if os.environ.get("ENGINE_DISABLED") != "1":
        checks["engine"] = time.time() - _beats.get("engine", STARTED) < STALE
    ok = all(checks.values())
    return JSONResponse({"ok": ok, **checks}, status_code=200 if ok else 503)


@router.post("/api/client-error")
def client_error(b: dict = Body(default={})):
    msg = re.sub(r"\s+", " ", str(b.get("message", "")))[:300].strip()
    if msg:
        where = re.sub(r"[?#].*", "", str(b.get("source", "")))[:120]
        body = scrub(f"{msg} @ {where}:{str(b.get('line', ''))[:8]} · build {str(b.get('build', ''))[:20]}")
        log.warning("ilova xatosi: %s", body)
        alert("Ilova xatosi: " + body, key="client:" + msg[:120], group="client", cap=3)
    return {"ok": True}
