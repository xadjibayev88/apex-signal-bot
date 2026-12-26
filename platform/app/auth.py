"""Google va Telegram orqali kirish.

- Google: Google Identity Services tugmasi ID token beradi, uni Google tokeninfo orqali tekshiramiz.
- Telegram Login Widget: hash = HMAC_SHA256(data_check_string, SHA256(bot_token)).
- Telegram Mini App: initData, secret = HMAC_SHA256("WebAppData", bot_token).
- Telegram bot orqali: sayt kod oladi -> t.me/<bot>?start=login_<kod> -> botda "Tasdiqlash" -> sayt so'rab turadi.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import logging
import os
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from . import botlang as bl

log = logging.getLogger("apex.auth")

GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
# Kirish boti. LOGIN_USE_CHANNEL_BOT=1 bo'lsa kanal boti (TELEGRAM_BOT_TOKEN) ishlatiladi:
# u holda boshqa hech qanday dastur shu botdan getUpdates o'qimasligi kerak.
BOT_TOKEN = (os.environ.get("LOGIN_BOT_TOKEN") or (os.environ.get("TELEGRAM_BOT_TOKEN", "")
             if os.environ.get("LOGIN_USE_CHANNEL_BOT") == "1" else "")).strip()
# Eski kirish boti (2026-12-23 gacha @ApexTrade_Uz_bot). LOGIN_BOT_TOKEN yangi botniki bo'lsa, TELEGRAM_BOT_TOKEN ko'prik bo'lib qoladi:
# yozganlarni yangi botga yo'naltiradi, yangi botda hali Start bosmaganlarga xabarni yetkazadi. O'chirish: LOGIN_USE_CHANNEL_BOT=0.
OLD_BOT_TOKEN = (os.environ.get("TELEGRAM_BOT_TOKEN", "") if os.environ.get("LOGIN_USE_CHANNEL_BOT") == "1" else "").strip()
if OLD_BOT_TOKEN == BOT_TOKEN:
    OLD_BOT_TOKEN = ""
_cur = threading.local()  # eski bot oqimida javoblar o'sha botdan ketadi
PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")
BOT_USERNAME = os.environ.get("LOGIN_BOT_USERNAME", "").strip().lstrip("@")
CODE_TTL = 600
MAX_AGE = 86400


def google_enabled() -> bool:
    return bool(GOOGLE_CLIENT_ID)


def telegram_enabled() -> bool:
    return bool(BOT_TOKEN and BOT_USERNAME)


# ------------------------------------------------------------------ Google
def _http_json(url: str, data: dict | None = None, timeout: float = 10) -> dict:
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers={"User-Agent": "apexory/1"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def verify_google(credential: str, fetch=_http_json) -> dict | None:
    """ID tokenni tekshiradi; to'g'ri bo'lsa {sub, email, name, picture} qaytaradi."""
    if not GOOGLE_CLIENT_ID or not credential or len(credential) > 4096:
        return None
    try:
        info = fetch("https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential}))
    except Exception as e:  # tarmoq yoki 400 (yaroqsiz token)
        log.info("google tokeninfo: %s", e)
        return None
    if info.get("aud") != GOOGLE_CLIENT_ID:
        return None
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        return None
    if int(info.get("exp", 0)) < time.time():
        return None
    if str(info.get("email_verified")).lower() != "true" or not info.get("email") or not info.get("sub"):
        return None
    return {"sub": info["sub"], "email": info["email"].lower(), "name": info.get("name") or "",
            "picture": info.get("picture") or ""}


# ------------------------------------------------------------------ Telegram widget / mini app
def verify_telegram_widget(data: dict, token: str | None = None) -> dict | None:
    if token is None and OLD_BOT_TOKEN:
        return verify_telegram_widget(data, BOT_TOKEN) or verify_telegram_widget(data, OLD_BOT_TOKEN)
    token = token or BOT_TOKEN
    got = str(data.get("hash", ""))
    if not token or not got:
        return None
    fields = {k: str(v) for k, v in data.items() if k != "hash" and v not in (None, "")}
    check = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
    want = hmac.new(hashlib.sha256(token.encode()).digest(), check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(want, got):
        return None
    if time.time() - int(fields.get("auth_date", 0)) > MAX_AGE:
        return None
    return {"id": int(fields["id"]), "name": " ".join(x for x in (fields.get("first_name"), fields.get("last_name")) if x),
            "username": fields.get("username", ""), "photo": fields.get("photo_url", "")}


def verify_telegram_webapp(init_data: str, token: str | None = None) -> dict | None:
    if token is None and OLD_BOT_TOKEN:
        return verify_telegram_webapp(init_data, BOT_TOKEN) or verify_telegram_webapp(init_data, OLD_BOT_TOKEN)
    token = token or BOT_TOKEN
    if not token or not init_data:
        return None
    pairs = dict(urllib.parse.parse_qsl(init_data, keep_blank_values=True))
    got = pairs.pop("hash", "")
    check = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    want = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not got or not hmac.compare_digest(want, got):
        return None
    if time.time() - int(pairs.get("auth_date", 0)) > MAX_AGE:
        return None
    try:
        u = json.loads(pairs.get("user", "{}"))
    except ValueError:
        return None
    if not u.get("id"):
        return None
    return {"id": int(u["id"]), "name": " ".join(x for x in (u.get("first_name"), u.get("last_name")) if x),
            "username": u.get("username", ""), "photo": u.get("photo_url", ""), "lang": bl.norm(u.get("language_code"))}


# ------------------------------------------------------------------ Telegram bot orqali kirish
_codes: dict[str, dict] = {}
_lock = threading.Lock()


def _gc() -> None:
    t = time.time()
    for k in [k for k, v in _codes.items() if t - v["t"] > CODE_TTL]:
        _codes.pop(k, None)


def start_login() -> str:
    code = secrets.token_urlsafe(12).replace("-", "x").replace("_", "y")
    with _lock:
        _gc()
        _codes[code] = {"t": time.time(), "user": None}
    return code


def login_status(code: str) -> str:
    with _lock:
        _gc()
        v = _codes.get(code)
    if not v:
        return "expired"
    return "ok" if v["user"] else "pending"


def confirm_login(code: str, tg_user: dict) -> bool:
    with _lock:
        _gc()
        v = _codes.get(code)
        if not v or v["user"]:
            return False
        v["user"] = tg_user
    return True


def take_login(code: str) -> dict | None:
    with _lock:
        v = _codes.get(code)
        if not v or not v["user"] or time.time() - v["t"] > CODE_TTL:
            return None
        _codes.pop(code, None)
    return v["user"]


def _token() -> str:
    return getattr(_cur, "token", None) or BOT_TOKEN


def _not_started(e: Exception) -> bool:
    """Foydalanuvchi yangi botda hali Start bosmaganmi? (Botni o'zi bloklagan bo'lsa — False, uni bezovta qilmaymiz.)"""
    if not OLD_BOT_TOKEN or _token() == OLD_BOT_TOKEN or not isinstance(e, urllib.error.HTTPError) or e.code not in (400, 403):
        return False
    text = e.read().decode("utf-8", "replace").lower()
    return "chat not found" in text or "can't initiate conversation" in text


def _with_new_bot(params: dict) -> dict:
    """Eski botdan ketadigan xabarga yangi bot tugmasini qo'shadi."""
    kb = params.get("reply_markup") or {}
    if not BOT_USERNAME or (kb and "inline_keyboard" not in kb):
        return params
    row = [{"text": f"➡️ @{BOT_USERNAME}", "url": f"https://t.me/{BOT_USERNAME}?start=app"}]
    return {**params, "reply_markup": {"inline_keyboard": [*kb.get("inline_keyboard", []), row]}}


def _tg(method: str, **params) -> dict:
    def call(token: str, p: dict) -> dict:
        data = {k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in p.items() if v is not None}
        return _http_json(f"https://api.telegram.org/bot{token}/{method}", data, timeout=40)
    try:
        return call(_token(), params)
    except urllib.error.HTTPError as e:
        if method not in ("sendMessage", "sendChatAction") or not _not_started(e):
            raise
        return call(OLD_BOT_TOKEN, _with_new_bot(params) if method == "sendMessage" else params)


def _tg_file(method: str, field: str, filename: str, blob: bytes, mime: str, **params) -> dict:
    """multipart/form-data bilan rasm yoki hujjat yuborish (faqat standart kutubxona)."""
    try:
        return _tg_upload(_token(), method, field, filename, blob, mime, params)
    except urllib.error.HTTPError as e:
        if not _not_started(e):
            raise
        return _tg_upload(OLD_BOT_TOKEN, method, field, filename, blob, mime, _with_new_bot(params))


def _tg_upload(token: str, method: str, field: str, filename: str, blob: bytes, mime: str, params: dict) -> dict:
    bnd = "apx" + secrets.token_hex(12)
    parts = []
    for k, v in params.items():
        if v is None:
            continue
        v = json.dumps(v) if isinstance(v, (dict, list)) else str(v)
        parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
                 f'Content-Type: {mime}\r\n\r\n'.encode() + blob + b"\r\n")
    body = b"".join(parts) + f"--{bnd}--\r\n".encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/{method}", data=body,
                                 headers={"Content-Type": f"multipart/form-data; boundary={bnd}"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode())


def on_wallet(tg_id: int, tx_id: int, approve: bool) -> str | None:  # main.py almashtiradi; None = admin emas
    return None


def on_order(tg_id: int, oid: int, approve: bool) -> str | None:  # main.py almashtiradi; None = admin emas
    return None


def is_admin_tg(tg_id: int) -> bool:  # main.py almashtiradi
    return False


def langs_of(tg_ids: list[int]) -> dict[int, str]:  # main.py almashtiradi: foydalanuvchi tanlagan xabar tili
    return {}


def on_admin_signal(tg_id: int, text: str):  # main.py almashtiradi; None = admin emas yoki signal emas
    return None


def on_admin_signal_confirm(tg_id: int, token: str, ok: bool) -> str | None:  # main.py almashtiradi
    return None


def on_admin_signal_photo(tg_id: int, caption: str, file_id: str):  # main.py almashtiradi; None = signal emas
    return None


def download_file(file_id: str, limit: int = 10_000_000) -> bytes:
    """Telegram'dagi faylni (rasm) yuklab oladi."""
    info = _tg("getFile", file_id=file_id)
    path = ((info or {}).get("result") or {}).get("file_path")
    if not path:
        raise RuntimeError("fayl topilmadi")
    with urllib.request.urlopen(f"https://api.telegram.org/file/bot{_token()}/{path}", timeout=40) as r:
        return r.read(limit)


def admin_chats() -> list[int]:  # main.py almashtiradi
    return []


SUP_TAG = "#aloqa"
SUP_HELLO = ("✉️ Savolingizni shu yerga yozing — matn yoki rasm (chek, skrinshot).\n"
             "Xabaringiz adminga boradi, javob shu botga keladi.")


def _support_in(send, msg: dict) -> bool:
    """Foydalanuvchi xabari → adminlarga (#aloqa <id> belgisi bilan). Admin «Reply» qilsa — javob egasiga."""
    frm = msg.get("from") or {}
    uid, chat = int(frm.get("id", 0)), msg["chat"]["id"]
    if msg.get("chat", {}).get("type") != "private" or not uid:
        return False
    rep = msg.get("reply_to_message") or {}
    if is_admin_tg(uid) and rep:
        m = re.search(SUP_TAG + r" (\d+)", (rep.get("text") or "") + (rep.get("caption") or ""))
        if not m:
            return False
        to = int(m.group(1))
        if msg.get("text"):
            r = send("sendMessage", chat_id=to, text="✉️ Admin javobi:\n\n" + msg["text"])
        else:
            r = send("copyMessage", chat_id=to, from_chat_id=chat, message_id=msg["message_id"])
        ok = bool((r or {}).get("ok", True))
        send("sendMessage", chat_id=chat, reply_to_message_id=msg["message_id"],
             text="✅ Javob yuborildi" if ok else "⚠️ Yuborilmadi — foydalanuvchi botni to'xtatgan bo'lishi mumkin")
        return True
    if is_admin_tg(uid):
        return False
    admins = admin_chats()
    if not admins:
        send("sendMessage", chat_id=chat, text="⚠️ Hozir admin ulanmagan. Birozdan keyin qayta yozing.")
        return True
    who = " ".join(x for x in (frm.get("first_name"), frm.get("last_name")) if x) or "Foydalanuvchi"
    head = f"💬 {who}" + (f" (@{frm['username']})" if frm.get("username") else "") + f"\n{SUP_TAG} {uid}"
    for a in admins:
        if msg.get("text"):
            send("sendMessage", chat_id=a, text=f"{head}\n\n{msg['text']}\n\n↩️ Javob berish: shu xabarga «Reply» qiling")
        else:
            send("copyMessage", chat_id=a, from_chat_id=chat, message_id=msg["message_id"],
                 caption=f"{head}\n\n{msg.get('caption') or ''}\n\n↩️ Javob: «Reply» qiling".strip())
    send("sendMessage", chat_id=chat, text="✅ Xabaringiz adminga yuborildi. Javob shu botga keladi.")
    return True


def _user_of(frm: dict) -> dict:
    return {"id": int(frm["id"]), "name": " ".join(x for x in (frm.get("first_name"), frm.get("last_name")) if x),
            "username": frm.get("username", ""), "photo": "", "lang": bl.norm(frm.get("language_code"))}


def _localized(send, chat, lang: str):
    """Yozgan odamga — uning tilida, boshqa chatga (admin yoki javob olayotgan foydalanuvchi) — o'sha chat tilida."""
    def out(method: str, **p):
        to = p.get("chat_id", chat)
        return send(method, **bl.params(p, lang if to == chat else langs_of([to]).get(to, "uz")))
    return out


def handle_update(upd: dict, send=None) -> None:
    msg = upd.get("message")
    frm0 = (msg or upd.get("callback_query") or {}).get("from") or {}
    me = int(frm0.get("id", 0) or 0)
    lang = langs_of([me]).get(me) or bl.norm(frm0.get("language_code"))
    send = _localized(send or _tg, (msg or {}).get("chat", {}).get("id", me), lang)
    if msg and isinstance(msg.get("text"), str) and bl.menu_source(msg["text"]) != msg["text"]:
        msg = {**msg, "text": bl.menu_source(msg["text"])}
    if msg and str(msg.get("text", "")).startswith("/start"):
        arg = msg["text"].split(maxsplit=1)[1] if " " in msg["text"] else ""
        chat = msg["chat"]["id"]
        if arg in ("aloqa", "support"):
            send("sendMessage", chat_id=chat, text=SUP_HELLO)
            return
        if arg.startswith("login_"):
            code = arg[6:]
            if login_status(code) != "pending":
                send("sendMessage", chat_id=chat, text="⏱ Kirish havolasi eskirgan. Saytda qaytadan «Telegram orqali kirish» ni bosing.")
                return
            send("sendMessage", chat_id=chat,
                 text="🔐 Apexory hisobiga kirishni tasdiqlaysizmi?\n\nFaqat hozir o'zingiz «Kirish» ni bosgan bo'lsangiz tasdiqlang. Havolani sizga birov yuborgan bo'lsa, tugmani bosmang: u hisobingizga kirib oladi.",
                 reply_markup={"inline_keyboard": [[{"text": "✅ Tasdiqlash va kirish", "callback_data": "tgl:" + code}]]})
        else:
            on_notify(int(msg["from"]["id"]), True)
            name = (msg.get("from") or {}).get("first_name") or "treyder"
            if arg in START_PAGES and PUBLIC_URL:      # t.me/<bot>?start=stats kabi havola: kerakli bo'lim tugmasi
                kb = {"inline_keyboard": [[page_button(arg, "📲 Ilovani ochish")]]}
            else:
                kb = menu_keyboard(is_admin_tg(int(msg["from"]["id"]))) or app_keyboard()
            send("sendMessage", chat_id=chat, reply_markup=kb, text=(
                f"👋 Salom, {name}!\n\n"
                "⛰ Apexory — kripto futures signallari.\n"
                "📲 Ilova Telegram ichida ochiladi — pastdagi menyudan tanlang:\n"
                "📡 Signallar · 💰 Balans · 📊 Natijalar · 👑 Premium\n\n"
                "⚠️ Moliyaviy maslahat emas."))
        return
    text0 = str((msg or {}).get("text", "")).strip()
    if msg and text0 == MENU["settings"]:
        _send_settings(send, msg["chat"]["id"], int(msg["from"]["id"]))
        return
    if msg and text0 == MENU["help"]:
        send("sendMessage", chat_id=msg["chat"]["id"], text=SUP_HELLO)
        return
    if msg and text0 == MENU["dash"]:
        if is_admin_tg(int((msg.get("from") or {}).get("id", 0))) and PUBLIC_URL:
            send("sendMessage", chat_id=msg["chat"]["id"], text="📊 Apexory boshqaruv paneli — onlayn, ro'yxatdan o'tganlar, obunalar va savdo faolligi.",
                 reply_markup=dashboard_keyboard())
        return
    cmd = str((msg or {}).get("text", "")).strip().split("@")[0].lower()
    if msg and (cmd in PAGE_CMDS or text0 in MENU_PAGES) and PUBLIC_URL:
        page = PAGE_CMDS.get(cmd) or MENU_PAGES[text0]
        hint = {"signals": "Faol va yopilgan signallar, grafik va TP/SL.", "wallet": "Balans, to'ldirish va yechib olish.",
                "stats": "Signallar natijalari va foyda statistikasi.", "premium": "Barcha signallar va avto-savdo.",
                "profile": "Hisob, xavfsizlik va sozlamalar."}[page]
        send("sendMessage", chat_id=msg["chat"]["id"], text=f"{dict(APP_PAGES)[page]} — {hint}",
             reply_markup={"inline_keyboard": [[page_button(page, "📲 Ochish")]]})
        return
    if msg and str(msg.get("text", "")).strip() == "/id":
        send("sendMessage", chat_id=msg["chat"]["id"], text=f"🆔 Telegram ID: {msg['from']['id']}")
        return
    if msg and str(msg.get("text", "")).strip() in ("/aloqa", "/support", "/help"):
        send("sendMessage", chat_id=msg["chat"]["id"], text=SUP_HELLO)
        return
    if msg and str(msg.get("text", "")).strip() == "/admin":
        _send_admin(send, msg["chat"]["id"], int(msg["from"]["id"]))
        return
    if msg and str(msg.get("text", "")).strip() in ("/dashboard", "/panel"):
        if is_admin_tg(int((msg.get("from") or {}).get("id", 0))) and PUBLIC_URL:
            send("sendMessage", chat_id=msg["chat"]["id"], text="📊 Apexory boshqaruv paneli — onlayn, ro'yxatdan o'tganlar, obunalar va savdo faolligi.",
                 reply_markup=dashboard_keyboard())
        return
    if msg and str(msg.get("text", "")).strip() in ("/settings", "/sozlamalar"):
        _send_settings(send, msg["chat"]["id"], int(msg["from"]["id"]))
        return
    if msg and str(msg.get("text", "")).strip() in ("/stop", "/start_signals"):
        on = msg["text"].strip() == "/start_signals"
        on_notify(int(msg["from"]["id"]), on)
        send("sendMessage", chat_id=msg["chat"]["id"],
             text="🔔 Signal xabarnomalari yoqildi." if on else "🔕 Signal xabarnomalari o'chirildi. Qayta yoqish: /start_signals")
        return
    if msg and msg.get("text") and not msg["text"].startswith("/") and is_admin_tg(int((msg.get("from") or {}).get("id", 0))):
        res = on_admin_signal(int(msg["from"]["id"]), msg["text"])
        if res is not None:
            text, kb = res
            send("sendMessage", chat_id=msg["chat"]["id"], text=text, **({"reply_markup": kb} if kb else {}))
            return
    if msg and msg.get("photo") and msg.get("caption") and is_admin_tg(int((msg.get("from") or {}).get("id", 0))):
        # admin rasmli signal: «Открыла шорт: 20х / Стоп: 41.30» + skrinshot (yoki to'liq signal rasm ostida)
        frm, cap = int(msg["from"]["id"]), msg["caption"]
        res = on_admin_signal_photo(frm, cap, msg["photo"][-1]["file_id"])
        if res is None:
            res = on_admin_signal(frm, cap)
        if res is not None:
            text, kb = res
            send("sendMessage", chat_id=msg["chat"]["id"], text=text, **({"reply_markup": kb} if kb else {}))
            return
    if msg and not str(msg.get("text", "")).startswith("/") and _support_in(send, msg):
        return
    cb = upd.get("callback_query")
    if cb and str(cb.get("data", "")).startswith("msig:"):
        _, act, tok = (cb["data"].split(":") + ["", ""])[:3]
        send("answerCallbackQuery", callback_query_id=cb["id"], text="⏳" if act == "ok" else "Bekor qilindi")
        res = on_admin_signal_confirm(int(cb["from"]["id"]), tok, act == "ok")
        if cb.get("message"):
            m = cb["message"]
            send("editMessageText", chat_id=m["chat"]["id"], message_id=m["message_id"],
                 text=(m.get("text") or "") + "\n\n" + (res or "Faqat admin uchun"), reply_markup={"inline_keyboard": []})
        return
    if cb and cb.get("data") == "sup:open":
        send("answerCallbackQuery", callback_query_id=cb["id"])
        send("sendMessage", chat_id=int(cb["from"]["id"]), text=SUP_HELLO)
        return
    if cb and cb.get("data") in ("set:open", "set:notify", "adm:open", "adm:receipts"):
        tg_id, chat = int(cb["from"]["id"]), cb["message"]["chat"]["id"] if cb.get("message") else int(cb["from"]["id"])
        mid = cb["message"]["message_id"] if cb.get("message") else None
        d = cb["data"]
        if d == "set:notify":
            linked, on = settings_info(tg_id)
            if linked:
                on_notify(tg_id, not on)
            send("answerCallbackQuery", callback_query_id=cb["id"],
                 text=("🔔 Yoqildi" if not on else "🔕 O'chirildi") if linked else "Avval ilovaga Telegram orqali kiring")
            _send_settings(send, chat, tg_id, edit=mid)
        elif d == "set:open":
            send("answerCallbackQuery", callback_query_id=cb["id"])
            _send_settings(send, chat, tg_id)
        elif d == "adm:open":
            send("answerCallbackQuery", callback_query_id=cb["id"])
            _send_admin(send, chat, tg_id, edit=mid)
        else:
            n = resend_receipts(tg_id)
            send("answerCallbackQuery", callback_query_id=cb["id"],
                 text="Faqat admin uchun" if n is None else (f"🧾 {n} ta chek yuborildi" if n else "Kutilayotgan chek yo'q"),
                 show_alert=n is None)
        return
    if cb and str(cb.get("data", "")).startswith("wal:"):
        _, act, tid = (cb["data"].split(":") + ["", ""])[:3]
        res = on_wallet(int(cb["from"]["id"]), int(tid) if tid.isdigit() else 0, act == "a")
        send("answerCallbackQuery", callback_query_id=cb["id"], text=res or "Faqat admin uchun", show_alert=res is None)
        if res and cb.get("message"):
            m = cb["message"]
            if m.get("caption") is not None:
                send("editMessageCaption", chat_id=m["chat"]["id"], message_id=m["message_id"],
                     caption=(m.get("caption") or "") + "\n\n" + res, reply_markup={"inline_keyboard": []})
            else:
                send("editMessageText", chat_id=m["chat"]["id"], message_id=m["message_id"],
                     text=(m.get("text") or "") + "\n\n" + res, reply_markup={"inline_keyboard": []})
        return
    if cb and str(cb.get("data", "")).startswith("ord:"):
        _, act, oid = (cb["data"].split(":") + ["", ""])[:3]
        res = on_order(int(cb["from"]["id"]), int(oid) if oid.isdigit() else 0, act == "a")
        send("answerCallbackQuery", callback_query_id=cb["id"], text=res or "Faqat admin uchun", show_alert=res is None)
        if res and cb.get("message"):
            m = cb["message"]
            send("editMessageCaption", chat_id=m["chat"]["id"], message_id=m["message_id"],
                 caption=(m.get("caption") or "") + "\n\n" + res, reply_markup={"inline_keyboard": []})
        return
    if cb and str(cb.get("data", "")).startswith("tgl:"):
        ok = confirm_login(cb["data"][4:], _user_of(cb["from"]))
        send("answerCallbackQuery", callback_query_id=cb["id"], text="Tasdiqlandi ✅" if ok else "Havola eskirgan")
        if ok and cb.get("message"):
            send("editMessageText", chat_id=cb["message"]["chat"]["id"], message_id=cb["message"]["message_id"],
                 text="✅ Tasdiqlandi. Saytga qayting, kirish avtomatik bo'ladi.")


# Mini App sahifalari: bot tugmalari va buyruqlari shu sahifalarni Telegram ichida ochadi.
APP_PAGES = [("signals", "📡 Signallar"), ("wallet", "💰 Balans"), ("stats", "📊 Natijalar"),
             ("premium", "👑 Premium"), ("profile", "👤 Profil")]
PAGE_CMDS = {"/signallar": "signals", "/signals": "signals", "/balans": "wallet", "/wallet": "wallet",
             "/natijalar": "stats", "/stats": "stats", "/premium": "premium", "/profil": "profile", "/profile": "profile"}


def page_button(page: str, text: str | None = None) -> dict:
    label = text or dict(APP_PAGES).get(page, "📲 Ilova")
    return {"text": label, "web_app": {"url": f"{PUBLIC_URL}/#/{page}"}}


def app_keyboard() -> dict | None:
    """Barcha tugmalar Mini App (web_app): ilova brauzerda emas, Telegram ichida ochiladi va initData bilan kiradi."""
    if not PUBLIC_URL:
        return None
    b = {k: page_button(k) for k, _ in APP_PAGES}
    return {"inline_keyboard": [
        [page_button("signals", "📲 Ilovani ochish")],
        [b["signals"], b["wallet"]],
        [b["stats"], b["premium"]],
        [b["profile"]],
    ]}


# Pastki doimiy menyu (egasi 2026-12-19: «GoTopic'dagidek»). Matn tugmalari matni bo'yicha ushlanadi.
MENU = {"app": "🚀 Ilovani ochish", "signals": "📡 Signallar", "wallet": "💰 Balans", "stats": "📊 Natijalar",
        "premium": "👑 Premium", "settings": "⚙️ Sozlamalar", "help": "💬 Aloqa", "dash": "📈 Dashboard"}
MENU_PAGES = {MENU["signals"]: "signals", MENU["wallet"]: "wallet", MENU["stats"]: "stats", MENU["premium"]: "premium"}


def menu_keyboard(admin: bool = False) -> dict | None:
    """Pastki doimiy menyu. «Ilovani ochish» — Mini App tugmasi; qolganlari bosilganda bot o'sha bo'limni ochadigan tugma yuboradi.
    Telegram pastki klaviaturadan ochilgan ilovaga hisobni aytmaydi (initData bo'sh, core.telegram.org/bots/webapps): ilova buni ko'rib,
    o'zini `?startapp` havolasi bilan qayta ochadi va kirish avtomatik bo'ladi (web/src/state/account.tsx `rejoin`)."""
    if not PUBLIC_URL:
        return None
    # Egasi (2026-12-19): foydalanuvchiga faqat «Ilovani ochish» va «Aloqa»; adminga yana «Dashboard».
    rows = [[{"text": MENU["app"], "web_app": {"url": f"{PUBLIC_URL}/#/signals"}}]]
    rows.append([{"text": MENU["help"]}, {"text": MENU["dash"]}] if admin else [{"text": MENU["help"]}])
    return {"keyboard": rows, "resize_keyboard": True, "is_persistent": True, "input_field_placeholder": "Menyudan tanlang"}


def settings_info(tg_id: int) -> tuple[bool, bool]:  # main.py almashtiradi: (hisob ulanganmi, xabarlar yoqilganmi)
    return False, False


def admin_summary(tg_id: int) -> str | None:  # main.py almashtiradi; None = admin emas
    return None


def resend_receipts(tg_id: int) -> int | None:  # main.py almashtiradi; None = admin emas
    return None


def _send_settings(send, chat, tg_id: int, edit: int | None = None) -> None:
    linked, on = settings_info(tg_id)
    text = ("⚙️ Sozlamalar\n\n" + (f"🔔 Signal xabarlari: {'yoqilgan ✅' if on else 'o‘chirilgan ⛔️'}" if linked
                                   else "Ilovaga hali Telegram orqali kirmagansiz. «📲 Ilovani ochish» ni bosing — hisob avtomatik ochiladi."))
    rows = [[{"text": "🔕 Xabarlarni o‘chirish" if on else "🔔 Xabarlarni yoqish", "callback_data": "set:notify"}]] if linked else []
    if is_admin_tg(tg_id):
        rows.append([{"text": "🛠 Admin panel", "callback_data": "adm:open"}])
    kb = {"inline_keyboard": rows}
    if edit:
        send("editMessageText", chat_id=chat, message_id=edit, text=text, reply_markup=kb)
    else:
        send("sendMessage", chat_id=chat, text=text, reply_markup=kb)


def dashboard_keyboard() -> dict:
    """Admin paneli — bot ichida Mini App bo'lib ochiladi (faqat Apexory bo'limi)."""
    return {"inline_keyboard": [[{"text": "📊 Dashboard", "web_app": {"url": PUBLIC_URL + "/admin/dashboard?only=apex"}}]]}


def _send_admin(send, chat, tg_id: int, edit: int | None = None) -> None:
    text = admin_summary(tg_id)
    if text is None:
        send("sendMessage", chat_id=chat, text="Bu bo‘lim faqat admin uchun.")
        return
    kb = {"inline_keyboard": [*([dashboard_keyboard()["inline_keyboard"][0]] if PUBLIC_URL else []),
                              [{"text": "🧾 Kutilayotgan cheklar", "callback_data": "adm:receipts"}],
                              [{"text": "🔄 Yangilash", "callback_data": "adm:open"},
                               {"text": "⚙️ Sozlamalar", "callback_data": "set:open"}]]}
    if edit:
        send("editMessageText", chat_id=chat, message_id=edit, text=text, reply_markup=kb)
    else:
        send("sendMessage", chat_id=chat, text=text, reply_markup=kb)


def on_notify(tg_id: int, on: bool) -> None:  # main.py almashtiradi (bazaga yozadi)
    pass


def _send_card(card, ids: dict, lang: str, p: dict) -> bool:
    """Xabarni rasm bilan yuboradi: rasm har til uchun bir marta yuklanadi, keyin file_id ishlatiladi.
    False — rasm chizilmadi yoki Telegram rad etdi (masalan, yangi botda Start bosilmagan): chaqiruvchi matn yuboradi."""
    if len(p["text"]) > 1024 or ids.get(lang) == "":
        return False
    body = {**{k: v for k, v in p.items() if k != "text" and v is not None}, "caption": p["text"]}
    try:
        if ids.get(lang):
            _tg("sendPhoto", photo=ids[lang], **body)
            return True
        blob = card(lang)
        if not blob:
            ids[lang] = ""
            return False
        ids[lang] = _tg_upload(_token(), "sendPhoto", "photo", "signal.png", blob, "image/png", body)["result"]["photo"][-1]["file_id"]
        return True
    except (urllib.error.HTTPError, KeyError, IndexError):
        return False


def send_many(chat_ids: list[int], text: str, card=None) -> None:
    """Signal xabarini fon oqimida yuboradi (Telegram limiti: ~25 xabar/soniya). card(til) → PNG yoki None."""
    if not BOT_TOKEN or not chat_ids:
        return
    langs = langs_of(chat_ids)
    photos: dict[str, str] = {}

    def run():
        for cid in chat_ids:
            try:
                lang = langs.get(cid, "uz")
                kb = {"inline_keyboard": [[page_button("signals", "📡 Signalni ilovada ko'rish")]]} if app_keyboard() else None
                p = bl.params({"chat_id": cid, "text": text, "reply_markup": kb}, lang)
                if not (card and _send_card(card, photos, lang, p)):
                    _tg("sendMessage", disable_web_page_preview="true", **p)
            except Exception as e:
                log.info("tg send %s: %s", cid, e)
            time.sleep(0.05)
    threading.Thread(target=run, daemon=True, name="tg-send").start()


MOVED = {"en": "🔁 We moved to a new bot: @{0}\n\nYour account, balance and results are kept. Open it and press “Start” 👇",
         "uz": "🔁 Yangi botga ko'chdik: @{0}\n\nHisobingiz, balansingiz va natijalaringiz saqlangan. Botni ochib, «Start» ni bosing 👇",
         "ru": "🔁 Мы переехали в новый бот: @{0}\n\nВаш аккаунт, баланс и результаты сохранены. Откройте его и нажмите «Start» 👇"}


def handle_old_update(u: dict) -> None:
    """Eski bot: tugmalar, admin ishlari va /stop avvalgidek; qolgan xabarlarga — yangi bot havolasi."""
    msg = u.get("message") or {}
    frm = msg.get("from") or {}
    if not msg or is_admin_tg(int(frm.get("id", 0))) or (msg.get("text") or "").split("@")[0].strip() == "/stop":
        handle_update(u)
        return
    if (msg.get("chat") or {}).get("type") != "private":
        return
    text = MOVED.get(bl.norm(frm.get("language_code")), MOVED["en"]).format(BOT_USERNAME)
    _tg("sendMessage", **_with_new_bot({"chat_id": msg["chat"]["id"], "text": text}))


def _tg_try(method: str, _times: int = 4, **params) -> dict:
    """Sozlash so'rovi: ulanish uzilsa yoki Telegram band bo'lsa qayta urinadi, bitta xato qolgan qadamlarni to'xtatmaydi."""
    for i in range(_times):
        try:
            return _tg(method, **params)
        except Exception as e:
            fatal = isinstance(e, urllib.error.HTTPError) and e.code < 500
            if fatal or i == _times - 1:
                log.warning("bot setup %s: %s", method, e)
                return {}
            time.sleep(1.5 * (i + 1))
    return {}


def _poll_old(stop: threading.Event) -> None:
    _cur.token = OLD_BOT_TOKEN
    if PUBLIC_URL:   # sayt manzili o'zgarsa ham eski botdagi «Open» tugmasi ishlasin
        _tg_try("setChatMenuButton", menu_button={"type": "web_app", "text": "Open", "web_app": {"url": PUBLIC_URL + "/#/signals"}})
    for code, text in (("", "We moved to @{0}"), ("uz", "Yangi botga ko'chdik: @{0}"), ("ru", "Мы переехали: @{0}")):
        _tg_try("setMyShortDescription", short_description=text.format(BOT_USERNAME), **({"language_code": code} if code else {}))
    _poll(stop, handle_old_update)


def _poll(stop: threading.Event, handle=None) -> None:
    offset = 0
    while not stop.is_set():
        try:
            r = _tg("getUpdates", offset=offset, timeout=25, allowed_updates=["message", "callback_query"])
            for u in r.get("result", []):
                offset = u["update_id"] + 1
                try:
                    (handle or handle_update)(u)
                except Exception:
                    log.exception("tg update")
        except Exception as e:
            log.warning("tg poll: %s", e)
            stop.wait(5)


# Bot profili uch tilda: standart — inglizcha, Telegram'i o'zbekcha yoki ruscha bo'lganlarga — o'z tilida.
COMMANDS = (("start", "Open the app", "Ilovani ochish", "Открыть приложение"),
            ("signals", "📡 Signals", "📡 Signallar", "📡 Сигналы"),
            ("wallet", "💰 Balance", "💰 Balans", "💰 Баланс"),
            ("stats", "📊 Results", "📊 Natijalar", "📊 Результаты"),
            ("premium", "👑 Premium", "👑 Premium", "👑 Premium"),
            ("profile", "👤 Profile", "👤 Profil", "👤 Профиль"),
            ("start_signals", "Turn signal messages on", "Signal xabarlarini yoqish", "Включить сообщения о сигналах"),
            ("stop", "Turn signal messages off", "Signal xabarlarini o'chirish", "Выключить сообщения о сигналах"),
            ("support", "Help and support", "Yordam va aloqa", "Помощь и поддержка"))
SHORT = ("Apexory: crypto futures signals. High risk. Not financial advice.", "Apexory — kripto futures signallari. Yuqori xavfli. Moliyaviy maslahat emas.",
         "Apexory: сигналы по криптофьючерсам. Высокий риск. Не финансовая рекомендация.")
ABOUT = ("⛰ Apexory: crypto futures signals inside Telegram.\n\n📡 Every signal shows entry, take profit and stop loss\n📊 Closed results are public, losses included\n"
         "🧪 Practise with a $100 virtual account\n\n⚠️ Futures trading is high risk. Not financial advice. Press “Start” 👇",
         "⛰ Apexory — kripto futures signallari Telegram ichida.\n\n📡 Har signalda kirish, TP va SL bor\n📊 Yopilgan natijalar ochiq, zararlari ham\n"
         "🧪 $100 virtual hisobda mashq qiling\n\n⚠️ Futures savdosi yuqori xavfli. Moliyaviy maslahat emas. «Start» ni bosing 👇",
         "⛰ Apexory: сигналы по криптофьючерсам в Telegram.\n\n📡 В каждом сигнале есть вход, TP и SL\n📊 Закрытые результаты открыты, включая убытки\n"
         "🧪 Практика на виртуальном счёте $100\n\n⚠️ Торговля фьючерсами связана с высоким риском. Не финансовая рекомендация. Нажмите «Start» 👇")


def bot_profile() -> list[tuple[str, dict]]:
    """Bot profilini sozlaydigan so'rovlar (testda ham, setup_bot'da ham shu ro'yxat)."""
    out: list[tuple[str, dict]] = []
    for i, code in enumerate(("", "uz", "ru")):
        lc = {"language_code": code} if code else {}
        out += [("setMyCommands", {"commands": [{"command": c[0], "description": c[i + 1]} for c in COMMANDS], **lc}),
                ("setMyShortDescription", {"short_description": SHORT[i], **lc}),
                ("setMyDescription", {"description": ABOUT[i], **lc})]
    if PUBLIC_URL:
        out.append(("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "Open", "web_app": {"url": PUBLIC_URL + "/#/signals"}}}))
    return out


def setup_bot() -> None:
    """Bot nomini aniqlaydi, menyu tugmasini (Mini App) va buyruqlarni o'rnatadi."""
    global BOT_USERNAME, HAS_MAIN_APP
    try:
        me = _tg_try("getMe").get("result", {})
        BOT_USERNAME = BOT_USERNAME or me.get("username", "")
        HAS_MAIN_APP = bool(me.get("has_main_web_app"))
        if not HAS_MAIN_APP:
            log.warning("Main Mini App yoqilmagan: @BotFather → Bot Settings → Configure Mini App. Havolalar hozircha botni ochadi.")
        for method, params in bot_profile():
            _tg_try(method, **params)
        # Bot nomi (username emas — uni faqat @BotFather o'zgartiradi). Telegram kunlik chegara qo'yadi, shuning uchun faqat farq bo'lsa.
        if _tg_try("getMyName").get("result", {}).get("name") not in (None, BOT_NAME):
            _tg_try("setMyName", name=BOT_NAME)
        log.info("login bot: @%s", BOT_USERNAME)
    except Exception as e:
        log.warning("bot setup: %s", e)


HAS_MAIN_APP = False
BOT_NAME = "Apexory"
START_PAGES = ("signals", "market", "wallet", "stats", "profile")


def launch_url(page: str = "") -> str:
    """Ulashiladigan havola. Main Mini App yoqilgan bo'lsa ilova darhol ochiladi, bo'lmasa — bot va «Ilovani ochish» tugmasi."""
    p = page if page in START_PAGES else ""
    if HAS_MAIN_APP:
        return f"https://t.me/{BOT_USERNAME}?startapp" + (f"={p}" if p else "")
    return f"https://t.me/{BOT_USERNAME}?start={p or 'app'}"


def start_bot() -> threading.Event | None:
    if not BOT_TOKEN or os.environ.get("LOGIN_BOT_POLLING", "1") == "0":
        return None
    threading.Thread(target=setup_bot, daemon=True, name="tg-setup").start()
    stop = threading.Event()
    threading.Thread(target=_poll, args=(stop,), daemon=True, name="tg-login").start()
    if OLD_BOT_TOKEN and BOT_USERNAME:
        threading.Thread(target=_poll_old, args=(stop,), daemon=True, name="tg-old").start()
    return stop
