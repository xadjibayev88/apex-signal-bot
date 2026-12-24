"""Binance kalitini ulash: tozalash, haqiqiy tekshiruv, saqlash. Ilova (spa_api) ham, eski sahifa (main) ham shu yo'ldan o'tadi.

Tartib muhim: avval kalit ruxsatlari so'raladi (kalit noto'g'ri, Secret mos emas, pul yechish yoqilgan), keyin Futures balansi
(Futures hisobi ochilmagan). Shunda har xatoga aniq sabab aytiladi. Kalit va Secret hech qachon javobda yoki logda chiqmaydi.
"""
from __future__ import annotations

import re
import threading
import time
from collections import deque

from sqlalchemy import select

from . import journal
from .binance import ExchangeError
from .db import ApiKey
from .security import decrypt, encrypt, keys_persistent

TRIES, WINDOW = 12, 10 * 60          # bitta hisobdan 10 daqiqada shuncha tekshiruv: Binance serverimizni bloklab qo'ymasin
_tries: dict[int, deque] = {}
_lock = threading.Lock()
_JUNK = re.compile(r"[\s\u200b-\u200f\u2060\ufeff]+")          # nusxalashda ilashgan bo'shliq va ko'rinmas belgilar
_KEY = re.compile(r"[A-Za-z0-9]{20,128}")

BAD_FORMAT = "Kalit formati noto'g'ri. API Key va Secret Key'ni Binance'dan to'liq nusxalang."
SELF_MADE = "Bu o'zingiz yaratgan (Self-generated) kalit. Binance'da kalit yaratishda «System generated» ni tanlang."
SAME = "Ikkala maydonda bitta matn turibdi. Birinchisiga API Key, ikkinchisiga Secret Key qo'yiladi."
UNKNOWN = ("Binance bu API Key'ni tanimadi. Uni to'liq qayta nusxalang. Kalit yaratilganda IP manzil kiritilgan bo'lsa, "
           "o'sha cheklov ham to'sadi.")
BAD_SECRET = "Secret Key bu API Key'ga mos kelmadi. Ikkalasini bitta kalitdan nusxalang."
WITHDRAW = "Bu kalitda PUL YECHISH ruxsati yoqilgan. Binance'da faqat «Futures» ruxsati bilan yangi kalit yarating."
NO_FUTURES_ACCOUNT = ("Kalit to'g'ri, lekin Futures hisobi ochilmagan yoki kalit undan oldin yaratilgan. Binance'da Futures hisobini "
                      "oching, keyin yangi kalit yarating.")
TOO_MANY = "Urinishlar ko'payib ketdi. 10 daqiqadan keyin qayta urining."


NOT_READY = "Serverda kalitlarni saqlash hali sozlanmagan. Birozdan keyin qayta urining."


class Refused(ValueError):
    """Kalit qabul qilinmadi; matni foydalanuvchiga ko'rsatiladi."""


def clean(v) -> str:
    return _JUNK.sub("", str(v or ""))


def _limit(uid: int) -> None:
    t = time.time()
    with _lock:
        q = _tries.setdefault(uid, deque())
        while q and t - q[0] > WINDOW:
            q.popleft()
        if len(q) >= TRIES:
            raise Refused(TOO_MANY)
        q.append(t)


def _say(e: ExchangeError, bad_key: str) -> Refused:
    code = str(e.code)
    return Refused(bad_key if code == "-2015" else BAD_SECRET if code == "-1022" else BAD_FORMAT if code == "-2014" else journal.explain(e))


def verify(client, uid: int, key: str, secret: str, testnet: bool = False) -> dict:
    """client — Binance mijozi sinfi. Balans va ruxsatlarni qaytaradi yoki Refused beradi. Hech narsa saqlamaydi."""
    if "PRIVATEKEY" in secret.upper() or "PUBLICKEY" in key.upper():
        raise Refused(SELF_MADE)
    if not (_KEY.fullmatch(key) and _KEY.fullmatch(secret)):
        raise Refused(BAD_FORMAT)
    if key == secret:
        raise Refused(SAME)
    if not keys_persistent():        # shifr kaliti vaqtinchalik: restartdan keyin saqlangan kalit ochilmay qolardi
        raise Refused(NOT_READY)
    _limit(uid)
    x = client(key, secret, testnet=testnet)
    perm: dict = {}
    try:
        x.sync_time()
        if not testnet:
            perm = x.restrictions()
    except ExchangeError as e:
        raise _say(e, UNKNOWN) from None
    if perm.get("enableWithdrawals"):
        raise Refused(WITHDRAW)
    try:
        bal = x.balance()
    except ExchangeError as e:
        raise _say(e, UNKNOWN if testnet else NO_FUTURES_ACCOUNT) from None
    return {"balance": bal, "futures": testnet or bool(perm.get("enableFutures"))}


def store(s, uid: int, key: str, secret: str, label: str = "Binance", testnet: bool = False) -> ApiKey:
    """Shifrlab yozadi. Shu kalit allaqachon ulangan bo'lsa — ikkinchi qator ochilmaydi, Secret yangilanadi."""
    hint = key[:4] + "…" + key[-4:]
    for k in s.scalars(select(ApiKey).where(ApiKey.user_id == uid, ApiKey.key_hint == hint, ApiKey.testnet.is_(testnet))):
        try:
            same = decrypt(k.key_enc) == key
        except ValueError:                  # shifr kaliti almashgan eski yozuv
            same = False
        if same:
            k.secret_enc = encrypt(secret)
            return k
    k = ApiKey(user_id=uid, label=(label or "").strip()[:60] or "Binance", key_enc=encrypt(key), secret_enc=encrypt(secret), key_hint=hint, testnet=testnet)
    s.add(k)
    return k
