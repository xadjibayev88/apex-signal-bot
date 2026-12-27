"""AI limiti tugashidan oldin egasiga Telegram xabari (egasi 2026-12-27).

Google kunlik limit sonini oldindan aytmaydi, faqat rad javobida (429) yozadi: birinchi marta tugaganda eslab qolinadi,
keyingi kunlari 80% ga yetganda oldindan ogohlantiriladi. Har pog'ona kuniga bir marta. Google kuni Tinch okeani vaqti bilan yangilanadi.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import threading
import urllib.error
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

log = logging.getLogger("apex.limits")
STATE = "ai_limits"
WARN = 0.8
_lock = threading.Lock()


def _today() -> str:
    return datetime.now(ZoneInfo("America/Los_Angeles")).strftime("%Y-%m-%d")


def _send(text: str) -> None:
    from . import auth as au

    def run():
        for cid in au.admin_chats():
            try:
                au._tg("sendMessage", chat_id=cid, text=text)
            except Exception as e:
                log.warning("limit xabari yuborilmadi: %s", type(e).__name__)
    threading.Thread(target=run, daemon=True, name="limit-alert").start()


def _change(f) -> None:
    """Holatni bazadan o'qib, o'zgartirib, qaytadan yozadi. Xato AI javobini to'xtatmaydi."""
    from . import db as D
    from .autosig.models import AutoState
    try:
        with _lock, D.Session() as s:
            row = s.get(AutoState, STATE) or AutoState(key=STATE)
            try:
                d = json.loads(row.value or "{}")
            except ValueError:
                d = {}
            if d.get("day") != _today():
                d = {"day": _today(), "used": {}, "warned": {}, "cap": d.get("cap", {})}
            text = f(d)
            row.value = json.dumps(d)
            s.add(row)
            s.commit()
        if text:
            _send(text)
    except Exception as e:
        log.warning("limit hisobi: %s", type(e).__name__)


def daily_cap(detail: str) -> int | None:
    try:
        d = json.loads(detail)
        d = d[0] if isinstance(d, list) else d
        for x in d["error"].get("details", []):
            for v in x.get("violations", []):
                if "requestsperday" in str(v.get("quotaId", "")).lower() and int(v.get("quotaValue", 0)) > 0:
                    return int(v["quotaValue"])
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        pass
    return None


def count(model: str) -> None:
    def f(d):
        n = d["used"][model] = d["used"].get(model, 0) + 1
        cap = d["cap"].get(model)
        if cap and n >= cap * WARN and not d["warned"].get(model):
            d["warned"][model] = 80
            return f"⚠️ Apexory: Google limiti tugayapti\n\n{model}: bugun {n} / {cap} so'rov. Tugasa, ilova zaxira modelga o'tadi."
    _change(f)


def refused(model: str, detail: str) -> None:
    cap = daily_cap(detail)
    if not cap:
        return

    def f(d):
        d["cap"][model] = cap
        if d["warned"].get(model) == 100:
            return None
        d["warned"][model] = 100
        return f"⛔ Apexory: Google limiti tugadi\n\n{model}: kunlik {cap} so'rov ishlatildi. Ilova zaxira modelda davom etadi."
    _change(f)


def live_gone() -> None:
    def f(d):
        if d["warned"].get("live"):
            return None
        d["warned"]["live"] = 100
        return ("⛔ Apexory: jonli AI limiti tugadi\n\nGoogle hamma jonli modelni vaqtincha chekladi. Suhbat serverdagi bepul ovozda davom etyapti, "
                "bir-ikki daqiqadan keyin jonli rejim yana sinaladi.")
    _change(f)


def _mark(x: str) -> str:
    return hashlib.sha256(x.encode()).hexdigest()[:8]


# Yoqilmagan bepul xizmatlar: rad javobida loyiha raqami bo'ladi (faqat o'qish so'rovi, pul ketmaydi).
ASK = ("https://translation.googleapis.com/language/translate/v2/languages", "https://www.googleapis.com/youtube/v3/videoCategories?part=id&id=1",
       "https://places.googleapis.com/v1/places/x")


def trace(key: str) -> str:
    """Kalit va u turgan Google loyihasining izi (o'zi emas): ilovalar bitta limitni bo'lishayotganini bilish uchun."""
    project, why = "", []
    for url in ASK:
        try:
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"x-goog-api-key": key}), timeout=10) as r:
                    code, body = r.status, r.read().decode(errors="replace")
            except urllib.error.HTTPError as e:
                code, body = e.code, e.read().decode(errors="replace")
            m = re.search(r'projects?[/ :"]+(?:number:)?(\d{6,})', body, re.I)
            if m:
                project = _mark(m[1])
                break
            why.append(f"{code} {','.join(re.findall(r'[A-Z]{3,}_[A-Z_]{3,}', body)[:2])}")
        except Exception as e:  # noqa: BLE001
            why.append(type(e).__name__)
    return f"Gemini kaliti izi: {_mark(key)}, loyiha izi: {project or 'nomalum (' + '; '.join(why) + ')'}"
