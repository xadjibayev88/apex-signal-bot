"""Bir martalik ish (egasi 2026-12-24): kanaldagi eski xabarlarda ilovaning eski manzilini yangisiga almashtiradi.

Ro'yxat — old_links.json: xabar ID → o'sha xabarning aynan matni, manzil o'rnida {app}. FIX_CHANNEL_LINKS=1 bo'lsa ishlaydi,
har xabar bir marta tahrirlanadi (autosig_state). Botga kanalda «Edit messages» huquqi kerak.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
from pathlib import Path

from ..db import Session
from . import telegram
from .models import AutoState

log = logging.getLogger("apex.autosig")
FILE = Path(__file__).with_name("old_links.json")
PACE = 3.5                       # soniya: Telegram bitta kanalga daqiqasiga ~20 amalga ruxsat beradi


def _edit(token: str, msg_id: int, text: str) -> str:
    """Bo'sh — tayyor; "stop" — davom etishdan foyda yo'q; "wait:N" — N soniyadan keyin; aks holda shu xabarning xatosi."""
    try:
        telegram._call(token, "editMessageText", {"chat_id": os.environ["TELEGRAM_CHANNEL"], "message_id": msg_id, "text": text,
                                                  "link_preview_options": {"is_disabled": True}})
    except urllib.error.HTTPError as e:
        if e.code == 429:
            return f"wait:{int(e.headers.get('Retry-After') or 30)}"
        why = telegram._why(e)
        if "not modified" in why:
            return ""
        if e.code in (401, 403) or "rights" in why or "chat not found" in why:
            log.error("Eski havolalar almashtirilmadi (%s). Botga kanalda «Edit messages» huquqini bering", why)
            return "stop"
        return why or str(e.code)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError):
        return "wait:30"
    return ""


def run(stop, app_url: str) -> int:
    if not (app_url and telegram.configured()):
        return 0
    token, done = telegram.tokens()[0], 0
    for mid, text in json.loads(FILE.read_text("utf-8")).items():
        key = f"relink:{mid}"
        with Session() as s:
            if s.get(AutoState, key):
                continue
        body, res = text.replace("{app}", app_url), "wait:0"
        for _ in range(4):
            res = _edit(token, int(mid), body)
            if not res.startswith("wait:") or stop.wait(int(res[5:])):
                break
        if res == "stop" or stop.is_set():
            break
        if res.startswith("wait:"):
            continue                       # keyingi ishga tushishda qayta uriniladi
        with Session() as s:
            s.add(AutoState(key=key, value=res[:100] or "ok"))
            s.commit()
        done += not res
        if res:
            log.warning("xabar %s tahrirlanmadi: %s", mid, res)
        if stop.wait(PACE):
            break
    log.info("Eski havolalar: %s ta xabar yangilandi", done)
    return done
