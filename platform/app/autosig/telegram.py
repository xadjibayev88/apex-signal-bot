"""Telegram Bot API orqali kanalga yozish (faqat standart kutubxona). Token logga yozilmaydi."""
from __future__ import annotations

import json
import logging
import os
import secrets
import time
import urllib.error
import urllib.request

log = logging.getLogger("apex.autosig")


REJECTED = (400, 401, 403)        # token bekor qilingan, bot kanalda admin emas yoki kanal topilmadi
PAUSE = 300                       # hamma bot rad etilsa shuncha soniya qayta urinilmaydi
_state = {"until": 0.0}


def tokens() -> list[str]:
    """Kanalga yozadigan botlar: avval ilova boti (LOGIN_BOT_TOKEN), keyin eski kanal boti."""
    found = [(os.environ.get(k) or "").strip() for k in ("LOGIN_BOT_TOKEN", "TELEGRAM_BOT_TOKEN")]
    return list(dict.fromkeys(x for x in found if x))


def configured() -> bool:
    return bool(tokens() and os.environ.get("TELEGRAM_CHANNEL"))


def _call(token: str, method: str, body: dict) -> dict:
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/{method}", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())["result"]


def _call_photo(token: str, blob: bytes, body: dict) -> dict:
    """Rasm + izoh (multipart). Matn «caption» bo'lib ketadi."""
    bnd = "apx" + secrets.token_hex(12)
    fields = {**{k: v for k, v in body.items() if k not in ("text", "disable_web_page_preview")}, "caption": body["text"]}
    head = "".join(f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{json.dumps(v) if isinstance(v, dict) else v}\r\n' for k, v in fields.items())
    data = (head + f'--{bnd}\r\nContent-Disposition: form-data; name="photo"; filename="signal.png"\r\nContent-Type: image/png\r\n\r\n').encode() + blob + f"\r\n--{bnd}--\r\n".encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendPhoto", data=data, headers={"Content-Type": f"multipart/form-data; boundary={bnd}"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode())["result"]


def _why(e: urllib.error.HTTPError) -> str:
    try:
        return str(json.loads(e.read().decode()).get("description", ""))[:150]
    except (ValueError, AttributeError):
        return ""


def send(text: str, reply_to: int | None = None, photo: bytes | None = None) -> int | None:
    """Xabar ID sini qaytaradi (rasm bo'lsa — rasm ostidagi izoh, 1024 belgigacha); sozlanmagan yoki xato bo'lsa None (signal mantig'i to'xtamaydi)."""
    if not configured() or time.time() < _state["until"]:
        return None
    body = {"chat_id": os.environ["TELEGRAM_CHANNEL"], "text": text, "disable_web_page_preview": True}
    if reply_to:
        body["reply_parameters"] = {"message_id": reply_to, "allow_sending_without_reply": True}
    first = ""
    for token in tokens():
        try:
            if photo and len(text) <= 1024:
                try:
                    return int(_call_photo(token, photo, body)["message_id"])
                except urllib.error.HTTPError as e:
                    log.warning("signal rasmi ketmadi (%s %s), matn yuboriladi", e.code, _why(e))
            return int(_call(token, "sendMessage", body)["message_id"])
        except urllib.error.HTTPError as e:
            first = first or f"{e.code} {_why(e)}"
            if e.code not in REJECTED:
                break
        except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError) as e:
            log.error("Telegram ulanmadi: %s", type(e).__name__)      # xabar ketgan bo'lishi mumkin: boshqa bot takrorlamaydi
            return None
    _state["until"] = time.time() + PAUSE
    log.error("Kanalga yozib bo'lmadi (%s). Ilova boti kanalda «Post messages» huquqi bilan admin bo'lsin", first)
    return None


def status() -> dict:
    """Ilova boti kanalga yoza oladimi (xabar yubormasdan tekshiradi)."""
    if not configured():
        return {"ok": False, "reason": "sozlanmagan"}
    token, chat = tokens()[0], os.environ["TELEGRAM_CHANNEL"]
    try:
        me = _call(token, "getMe", {})
        m = _call(token, "getChatMember", {"chat_id": chat, "user_id": me["id"]})
        ok = m.get("status") == "creator" or bool(m.get("status") == "administrator" and m.get("can_post_messages"))
        return {"ok": ok, "bot": me.get("username"), "edit": m.get("status") == "creator" or bool(m.get("can_edit_messages")), "reason": "" if ok else f"bot kanalda: {m.get('status')}"}
    except urllib.error.HTTPError as e:
        return {"ok": False, "reason": f"{e.code} {_why(e)}"}
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError) as e:
        return {"ok": False, "reason": type(e).__name__}
