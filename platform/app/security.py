"""Parol xeshi (scrypt) va API kalitlarni shifrlash (Fernet)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets

from cryptography.fernet import Fernet, InvalidToken

SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_urlsafe(32)  # bo'lmasa har restartda sessiyalar tushadi


def _fernet() -> Fernet:
    key = os.environ.get("ENCRYPTION_KEY")
    if not key:  # lokal ishlash uchun; Railway'da ENCRYPTION_KEY albatta qo'yiladi
        key = base64.urlsafe_b64encode(hashlib.sha256(("enc:" + SECRET_KEY).encode()).digest()).decode()
    return Fernet(key.encode())


def keys_persistent() -> bool:
    """Server qayta ishga tushsa ham shifrlangan kalitlar ochiladimi. Yo'q bo'lsa birja kaliti qabul qilinmaydi."""
    return bool(os.environ.get("ENCRYPTION_KEY") or os.environ.get("SECRET_KEY")) or not os.environ.get("RAILWAY_ENVIRONMENT")


def encrypt(text: str) -> str:
    return _fernet().encrypt(text.encode()).decode()


def decrypt(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        raise ValueError("kalitni ochib bo'lmadi (ENCRYPTION_KEY o'zgarganmi?)") from None


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2 ** 14, r=8, p=1)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def check_password(password: str, stored: str) -> bool:
    try:
        _, salt_b64, h_b64 = stored.split("$")
        h = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt_b64), n=2 ** 14, r=8, p=1)
        return hmac.compare_digest(h, base64.b64decode(h_b64))
    except (ValueError, TypeError):
        return False
