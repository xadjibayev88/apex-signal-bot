"""Telegram Bot API orqali kanalga yozish (faqat standart kutubxona). Token logga yozilmaydi."""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request

log = logging.getLogger("apex.autosig")


def configured() -> bool:
    return bool(os.environ.get("TELEGRAM_BOT_TOKEN") and os.environ.get("TELEGRAM_CHANNEL"))


def send(text: str, reply_to: int | None = None) -> int | None:
    """Xabar ID sini qaytaradi; sozlanmagan yoki xato bo'lsa None (signal mantig'i to'xtamaydi)."""
    if not configured():
        return None
    body = {"chat_id": os.environ["TELEGRAM_CHANNEL"], "text": text, "disable_web_page_preview": True}
    if reply_to:
        body["reply_parameters"] = {"message_id": reply_to, "allow_sending_without_reply": True}
    req = urllib.request.Request(f"https://api.telegram.org/bot{os.environ['TELEGRAM_BOT_TOKEN']}/sendMessage",
                                 data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return int(json.loads(r.read().decode())["result"]["message_id"])
    except urllib.error.HTTPError as e:
        log.error("Telegram xato %s: %s", e.code, e.read()[:200])
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError) as e:
        log.error("Telegram ulanmadi: %s", type(e).__name__)
    return None
