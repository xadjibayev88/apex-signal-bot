"""Umumiy chat (egasi 2026-12-22): ilovaga kirgan foydalanuvchilar bir-biri bilan yozishadi.

- O'qish va yozish — faqat kirgan foydalanuvchi (PIN qulfi SessionGuard'da). Yozish uchun taxallus tanlanadi.
- Email, Telegram ismi, balans va savdolar chatda hech qachon ko'rinmaydi.
- Firibgarlikdan himoya: havola, @manzil, telefon, karta, hamyon manzili va API kalit yuborilmaydi; «admin» / «support» kabi
  taxallus olinmaydi; 3 xil a'zo shikoyat qilgan xabar yashiriladi; admin o'chiradi yoki yozishni vaqtincha to'xtatadi.
- Xabarlar bazadan o'chirilmaydi, faqat yashiriladi.
"""
from __future__ import annotations

import re
import time
import unicodedata
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from . import main as M
from .db import ChatMember, ChatMessage, ChatReport, User, Visit

router = APIRouter(prefix="/api/chat")

PAGE = 50
MAX_TEXT = 500
GAP_SEC = 2            # ikki xabar orasi
PER_MIN = 10
REPEAT_MIN = 10        # shu daqiqa ichida bir xil matn qayta yuborilmaydi
HIDE_REPORTS = 3
OVERLAP = 10           # parallel yozilgan xabarning raqami kichik bo'lib qolsa ham o'tkazib yuborilmasin
HERE_SEC = 20          # shu vaqt ichida chatni so'ragan odam «hozir chatda»
GONE_MIN = 15          # yashirilgan xabarlar shu vaqt davomida ochiq ekranlardan ham olib tashlanadi

_here: dict[int, float] = {}

_LINK = re.compile(r"https?:|www\.|\bt\.me\b|\btg:|[\w-]{2,}\.(?:com|net|org|uz|ru|io|me|xyz|top|site|online|info|app|link|club|shop|pro|vip|cc|co|ly|gl|biz|live|finance|exchange)\b", re.I)
_HANDLE = re.compile(r"(?<![\w.])@\w{4,}")
_PHONE = re.compile(r"\+\d[\d\s()-]{8,}\d|\b998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b|(?<![\d.,$])(?:33|50|55|77|88|9[0-9])[\s-]?\d{3}[\s-]\d{2}[\s-]\d{2}(?![\d.,])")
_CARD = re.compile(r"\b(?:8600|9860|5614|6262|4\d{3}|5[1-5]\d{2})(?:[ -]?\d{4}){3}\b")
_SECRET = re.compile(r"\b0x[0-9a-f]{40}\b|\bT[A-Za-z0-9]{33}\b|\b(?:bc1|[13])[A-Za-z0-9]{25,60}\b|[A-Za-z0-9]{40,}", re.I)
# «l» va «1» → «i» bo'lgani uchun so'zlar shu ko'rinishda yozilgan
_RESERVED = re.compile(r"apex|admin|support|moder|binance|teiegram|rasmiy|officiai|operator|yordam|qoiiab")
_NICK = re.compile(r"[^\W_](?:[\w .\-]*[^\W_])?")
# Ko'zga bir xil ko'rinadigan harflar: kirillcha «аdmin» ham «admin» deb tekshiriladi
_LOOK = str.maketrans({"а": "a", "е": "e", "ё": "e", "з": "3", "і": "i", "ї": "i", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c",
                       "т": "t", "у": "y", "х": "x", "ј": "j", "ѕ": "s", "ԁ": "d", "п": "n", "и": "i", "д": "d", "б": "b", "в": "b",
                       "0": "o", "1": "i", "l": "i", "|": "i", "!": "i", "$": "s", "@": "a", "4": "a", "5": "s"})


def _err(msg: str, code: int = 400):
    return JSONResponse({"message": msg}, status_code=code)


def _user(request: Request, s) -> User | None:
    return s.get(User, request.session.get("uid") or 0)


def _utc(d: datetime | None) -> datetime | None:
    return d if d is None or d.tzinfo else d.replace(tzinfo=timezone.utc)


def _ms(d: datetime) -> int:
    return int(_utc(d).timestamp() * 1000)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def clean(text: object, limit: int) -> str:
    """Ko'rinmas va yo'nalishni buzadigan belgilarsiz matn; 2 tadan ko'p bo'sh qator qisqaradi."""
    raw = unicodedata.normalize("NFC", str(text or ""))
    raw = "".join(c for c in raw if c == "\n" or c == "\u200d" or unicodedata.category(c) not in ("Cc", "Cf", "Co", "Cs", "Zl", "Zp"))
    raw = re.sub(r"[^\S\n]+", " ", raw)
    return re.sub(r"\s*\n\s*\n\s*", "\n\n", raw).strip()[:limit + 1]


def nick_key(nick: str) -> str:
    base = unicodedata.normalize("NFKD", nick).lower().translate(_LOOK)
    return "".join(c for c in base if c.isalnum())[:40]


def nick_problem(nick: str) -> str | None:
    if not 2 <= len(nick) <= 20:
        return "Taxallus 2 tadan 20 tagacha belgi bo'lsin"
    if not _NICK.fullmatch(nick) or not nick_key(nick):
        return "Taxallusda faqat harf, raqam, probel, nuqta va chiziqcha bo'lsin"
    if _RESERVED.search(nick_key(nick)):
        return "Bu taxallusni olib bo'lmaydi. Boshqasini tanlang."
    if _LINK.search(nick):
        return "Taxallusda havola bo'lmasin"
    return None


def text_problem(text: str) -> str | None:
    if not text:
        return "Xabar bo'sh"
    if len(text) > MAX_TEXT:
        return f"Xabar {MAX_TEXT} belgidan oshmasin"
    flat = unicodedata.normalize("NFKC", text)
    if _LINK.search(flat) or _HANDLE.search(flat):
        return "Chatga havola va @manzil yozib bo'lmaydi"
    if _PHONE.search(flat) or _CARD.search(flat):
        return "Chatga telefon yoki karta raqami yozib bo'lmaydi"
    if _SECRET.search(flat):
        return "Chatga hamyon manzili yoki API kalit yozib bo'lmaydi"
    return None


def _rows(s, msgs: list[ChatMessage], me: User) -> list[dict]:
    if not msgs:
        return []
    quoted = {m.reply_to for m in msgs if m.reply_to}
    quotes = {q.id: q for q in s.scalars(select(ChatMessage).where(ChatMessage.id.in_(quoted), ChatMessage.hidden_at.is_(None)))} if quoted else {}
    ids = {m.user_id for m in msgs} | {q.user_id for q in quotes.values()}
    who = {m.user_id: (m.nick, bool(adm)) for m, adm in s.execute(
        select(ChatMember, User.is_admin).join(User, User.id == ChatMember.user_id).where(ChatMember.user_id.in_(ids)))}
    reports = dict(s.execute(select(ChatReport.message_id, func.count()).where(ChatReport.message_id.in_([m.id for m in msgs]))
                             .group_by(ChatReport.message_id)).all()) if me.is_admin else {}
    out = []
    for m in msgs:
        nick, adm = who[m.user_id]
        q = quotes.get(m.reply_to)
        out.append({"id": m.id, "uid": m.user_id, "nick": nick, "admin": adm, "text": m.text, "at": _ms(m.created), "mine": m.user_id == me.id,
                    "reply": {"nick": who[q.user_id][0], "text": q.text[:120]} if q else None,
                    **({"reports": reports[m.id]} if m.id in reports else {})})
    return out


def _online(s) -> int:
    return int(s.scalar(select(func.count(func.distinct(Visit.user_id))).where(Visit.last_at > _now() - timedelta(minutes=5), Visit.user_id.is_not(None))) or 0)


def _here_now(s, uid: int) -> list[str]:
    t = time.time()
    _here[uid] = t
    for k in [k for k, v in _here.items() if t - v > HERE_SEC]:
        _here.pop(k, None)
    return list(s.scalars(select(ChatMember.nick).where(ChatMember.user_id.in_(list(_here))).order_by(ChatMember.nick).limit(30)))


@router.get("/feed")
def feed(request: Request, after: int = 0, before: int = 0, s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    q = select(ChatMessage).where(ChatMessage.hidden_at.is_(None))
    if after > 0:
        msgs = list(s.scalars(q.where(ChatMessage.id > after - OVERLAP).order_by(ChatMessage.id).limit(200)))
    else:
        if before > 0:
            q = q.where(ChatMessage.id < before)
        msgs = list(s.scalars(q.order_by(ChatMessage.id.desc()).limit(PAGE)))[::-1]
    out = {"messages": _rows(s, msgs, u)}
    if after <= 0:
        out["more"] = len(msgs) == PAGE
    if before > 0:
        return out
    m = s.get(ChatMember, u.id)
    muted = _utc(m.muted_until) if m else None
    here = _here_now(s, u.id)
    out.update(nick=m.nick if m else None, admin=bool(u.is_admin), mutedUntil=_ms(muted) if muted and muted > _now() else None,
               here=here, online=max(_online(s), len(_here)),
               gone=list(s.scalars(select(ChatMessage.id).where(ChatMessage.hidden_at > _now() - timedelta(minutes=GONE_MIN)))) if after > 0 else [])
    return out


@router.get("/unread")
def unread(request: Request, after: int = 0, s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    since = _now() - timedelta(days=3)
    n = s.scalar(select(func.count()).select_from(ChatMessage).where(
        ChatMessage.hidden_at.is_(None), ChatMessage.id > after, ChatMessage.created > since, ChatMessage.user_id != u.id)) or 0
    return {"n": min(int(n), 99), "online": _online(s)}


@router.post("/join")
def join(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    nick = clean(b.get("nick"), 20).replace("\n", " ")
    bad = nick_problem(nick)
    if bad:
        return _err(bad)
    m = s.get(ChatMember, u.id)
    if m:
        m.nick, m.nick_key = nick, nick_key(nick)
    else:
        s.add(ChatMember(user_id=u.id, nick=nick, nick_key=nick_key(nick)))
    try:
        s.commit()
    except IntegrityError:
        s.rollback()
        return _err("Bu taxallus band. Boshqasini tanlang.", 409)
    return {"nick": nick}


@router.post("")
def send(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    # Qator qulfi: bir vaqtda yuborilgan so'rovlar cheklovni chetlab o'tmasin
    m = s.scalar(select(ChatMember).where(ChatMember.user_id == u.id).with_for_update())
    if not m:
        return _err("Avval taxallus tanlang", 403)
    now, muted = _now(), _utc(m.muted_until)
    if muted and muted > now:
        return _err("Sizga vaqtincha yozish yopilgan", 403)
    text = clean(b.get("text"), MAX_TEXT)
    bad = text_problem(text)
    if bad:
        return _err(bad)
    mine = list(s.scalars(select(ChatMessage).where(ChatMessage.user_id == u.id, ChatMessage.created > now - timedelta(minutes=REPEAT_MIN))
                          .order_by(ChatMessage.id.desc()).limit(60)))
    if mine and (now - _utc(mine[0].created)).total_seconds() < GAP_SEC or sum(_utc(x.created) > now - timedelta(minutes=1) for x in mine) >= PER_MIN:
        return _err("Juda tez yozyapsiz. Biroz kuting.", 429)
    if any(x.text.casefold() == text.casefold() for x in mine) and len(text) > 12:
        return _err("Bu xabarni hozirgina yozgansiz", 409)
    reply = b.get("reply")
    reply = reply if isinstance(reply, int) and not isinstance(reply, bool) and 0 < reply < 2**31 else None
    if reply is not None:
        q = s.get(ChatMessage, reply)
        reply = reply if q and q.hidden_at is None else None
    msg = ChatMessage(user_id=u.id, text=text, reply_to=reply, created=now)
    s.add(msg)
    s.commit()
    return _rows(s, [msg], u)[0]


def _visible(s, mid: int) -> ChatMessage | None:
    m = s.get(ChatMessage, mid) if 0 < mid < 2**31 else None
    return m if m and m.hidden_at is None else None


@router.delete("/{mid}")
def remove(mid: int, request: Request, s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    m = _visible(s, mid)
    if not m or (m.user_id != u.id and not u.is_admin):
        return _err("Xabar topilmadi", 404)
    m.hidden_at, m.hidden_by = _now(), "self" if m.user_id == u.id else "admin"
    s.commit()
    return {"ok": True}


@router.post("/{mid}/report")
def report(mid: int, request: Request, s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    if not s.get(ChatMember, u.id):
        return _err("Avval taxallus tanlang", 403)
    m = _visible(s, mid)
    if not m or m.user_id == u.id:
        return _err("Xabar topilmadi", 404)
    s.add(ChatReport(message_id=mid, user_id=u.id))
    try:
        s.flush()
    except IntegrityError:
        s.rollback()
        return {"ok": True}
    author = s.get(User, m.user_id)
    n = s.scalar(select(func.count()).select_from(ChatReport).where(ChatReport.message_id == mid)) or 0
    if n >= HIDE_REPORTS and not (author and author.is_admin):
        m.hidden_at, m.hidden_by = _now(), "reports"
    s.commit()
    return {"ok": True}


@router.post("/{mid}/mute")
def mute(mid: int, request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    """Admin: xabar muallifiga vaqtincha yozishni yopadi (hours=0 — ochadi)."""
    u = _user(request, s)
    if not u or not u.is_admin:
        return _err("Faqat admin uchun", 403)
    m = s.get(ChatMessage, mid) if 0 < mid < 2**31 else None
    member = s.get(ChatMember, m.user_id) if m else None
    author = s.get(User, m.user_id) if m else None
    if not member or (author and author.is_admin):
        return _err("Xabar topilmadi", 404)
    try:
        hours = min(max(int(b.get("hours", 24)), 0), 24 * 365)
    except (TypeError, ValueError):
        return _err("Muddat noto'g'ri")
    member.muted_until = _now() + timedelta(hours=hours) if hours else None
    s.commit()
    return {"ok": True}
