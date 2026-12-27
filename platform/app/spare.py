"""Oddiy ovozli rejim (egasi 2026-12-27): jonli AI vaqti yoki Google limiti tugasa, ovozli suhbat shu yo'lda davom etadi.

Savol ovozi bitta so'rov bilan matnli modelga boradi (eshitish va javob birga), javobni serverdagi bepul o'zbekcha ovoz o'qiydi (app/uzvoice.py).
Soatlik savollar soni yozma AI bilan bitta hisobda (assistant.LIMIT_USER / LIMIT_GUEST). Ovoz saqlanmaydi.
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
import re
import struct
import urllib.error

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response

from . import assistant as A
from . import know as K
from . import main as M
from . import uzvoice
from .db import User
from .netguard import client_ip, take

log = logging.getLogger("apex.spare")
router = APIRouter(prefix="/api/assistant/live")
RATE = 16000
MAX_SECONDS = 46
MAX_BODY = int(MAX_SECONDS * RATE * 2 * 4 / 3) + 60_000
SAYS = (60, 60)                # bir odamga daqiqasiga shuncha gap o'qiladi
CARDS = ("price", "market", "news")
NOTHING = re.compile(r"SAVOL\W*[-–]?\s*$", re.I)   # model gap eshitmaganini aytdi
HEAR = """

OVOZLI SAVOL: oxirgi xabar — foydalanuvchining ovozi, javobing esa ovoz chiqarib o'qiladi.
Vosita kerak bo'lsa avval uni chaqir. Keyin yozadigan yakuniy javobingning BIRINCHI qatorida faqat «SAVOL: » va uning gapini aynan, o'zi aytgan tilda yoz (o'zbekcha gap — lotin yozuvida; turkcha yoki qozoqchaga o'xshab eshitilsa ham o'zbekcha deb yoz). Tushunarli gap bo'lmasa «SAVOL: -» deb yoz va to'xta.
IKKINCHI qatordan javob: 1–3 qisqa gap, jonli so'zlashuv ohangida, ro'yxat, belgi, emoji va havolasiz. Narx va foizni yaxlitlab ayt.
"""


def wav16(pcm: bytes) -> bytes:
    return struct.pack("<4sI4s4sIHHIIHH4sI", b"RIFF", 36 + len(pcm), b"WAVE", b"fmt ", 16, 1, 1, RATE, RATE * 2, 2, 16, b"data", len(pcm)) + pcm


def split(raw: str) -> tuple[str, str]:
    """Modelning javobi → (eshitilgan gap, javob)."""
    m = re.match(r"\s*\**SAVOL\**\s*:\s*(.*?)(?:\n|$)(.*)", raw, re.S | re.I)
    if not m:
        return "", raw.strip()
    heard = m[1].strip(" *\"«»")
    return ("" if heard in ("-", "–", "") else heard), m[2].strip()


async def _read(request: Request) -> dict:
    if int(request.headers.get("content-length") or 0) > MAX_BODY:
        return {}
    try:
        raw = await request.body()
        b = json.loads(raw) if len(raw) <= MAX_BODY else {}
    except ValueError:
        b = {}
    return b if isinstance(b, dict) else {}


@router.post("/talk")
async def talk(request: Request, s=Depends(M.db)):
    key = A._key()
    if not key:
        return JSONResponse({"code": "no_key", "message": "Ovozli suhbat hali ulanmagan."}, status_code=503)
    b = await _read(request)
    try:
        pcm = base64.b64decode(b.get("audio") or "", validate=True)
    except (binascii.Error, TypeError, ValueError):
        pcm = b""
    if not RATE // 4 <= len(pcm) <= MAX_SECONDS * RATE * 2 or len(pcm) % 2:
        return JSONResponse({"code": "quiet", "message": "Ovozingiz eshitilmadi."}, status_code=400)
    u = s.get(User, request.session.get("uid") or 0)
    who = f"u{u.id}" if u else f"ip{client_ip(request) or '-'}"
    if not A._allowed(who, A.LIMIT_USER if u else A.LIMIT_GUEST):
        return JSONResponse({"code": "limit", "message": "Bir soatlik savollar soni tugadi. Birozdan keyin yana so'rang."}, status_code=429)
    uzvoice.voice.warm()                                # javob tayyor bo'lguncha ovoz ham tayyor turadi
    tz = K.zone(b.get("tz"))
    system = A.SYSTEM + A.app_context(s, u) + K.clock(tz) + A._market_context(s) + A._lang_rule(b.get("lang")) + HEAR
    if u and u.name:
        system += f"\nFoydalanuvchi ismi (faqat ma'lumot): {A._clean(u.name, 40)}"
    rows = A._contents(b.get("history") if isinstance(b.get("history"), list) else [], "Savolim shu ovozda:")
    rows[-1]["parts"].append({"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(wav16(pcm)).decode()}})
    body = {"systemInstruction": {"parts": [{"text": system}]}, "contents": rows, "generationConfig": {"temperature": 0.5, "maxOutputTokens": 700}}
    cards: list[dict] = []

    def run(name: str, args: dict) -> dict:
        r = K.run(name, args, tz)
        if name in CARDS and r.get("card") and len(cards) < 3:
            cards.append({"kind": name, **r["card"]})
        return r["say"]
    try:
        raw = await asyncio.to_thread(A._call, key, body, run)
        heard, text = split(raw)
    except urllib.error.HTTPError as e:
        log.warning("oddiy ovozli rejim: http %s", e.code)
        return JSONResponse({"code": "busy", "message": "Apex hozir band. Birozdan keyin qayta so'rang."}, status_code=503)
    except Exception as e:
        log.warning("oddiy ovozli rejim: %s", type(e).__name__)
        return JSONResponse({"code": "net", "message": "Apex hozir javob bera olmadi. Qayta urinib ko'ring."}, status_code=503)
    if not text or (not heard and NOTHING.search(raw)):
        log.warning("oddiy ovozli rejim: gap tushunilmadi (%.1f s ovoz, javob %d belgi, SAVOL qatori %s)", len(pcm) / RATE / 2, len(raw), "bor" if "SAVOL" in raw else "yo'q")
        return JSONResponse({"code": "quiet", "message": "Ovozingiz eshitilmadi. Telefonga yaqinroq gapiring."}, status_code=422)
    return {"heard": heard[:400], "text": text[:2000], "cards": cards}


@router.post("/say")
async def say(request: Request, s=Depends(M.db)):
    who = f"u{request.session.get('uid')}" if request.session.get("uid") else f"ip{client_ip(request) or '-'}"
    if take("say", who, *SAYS):
        return Response(status_code=429)
    text = uzvoice.speakable(A._clean((await _read(request)).get("text"), 400))
    wav = await asyncio.to_thread(uzvoice.voice.speak, text) if text else None
    return Response(wav, media_type="audio/wav", headers={"cache-control": "no-store"}) if wav else Response(status_code=503)


def check() -> None:
    """Ishga tushganda bir marta: serverda ovoz ishlayaptimi (logga faqat vaqt va hajm yoziladi)."""
    import time
    if not uzvoice.voice.available:
        log.warning("O'zbekcha server ovozi: yo'q")
        return
    t = time.time()
    wav = uzvoice.voice.speak("Assalomu alaykum, men Apex.")
    log.warning("O'zbekcha server ovozi: %s", f"ishlaydi, {time.time() - t:.1f} s, {len(wav) // 1024} KB" if wav else "ISHLAMADI")
