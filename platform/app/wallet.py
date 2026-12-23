"""Balans (umumiy hisob): to'ldirish, yechish va umumiy hisob savdosi natijasini taqsimlash.

Halollik qoidalari:
- Balans faqat admin tasdiqlagan haqiqiy to'lovlar va umumiy hisobning HAQIQIY yopilgan savdolaridan hisoblanadi.
- Umumiy hisob = admin'ning Binance hisobidagi "Avto-savdo" boti (POOL). Uning har bir yopilgan savdosining sof
  natijasi (foyda - komissiya) balansi bor foydalanuvchilarga balans ulushiga qarab taqsimlanadi:
  ulush = foydalanuvchi balansi / umumiy hisob kapitali (Binance'dagi haqiqiy balans).
- Yechib olish: foydalanuvchi so'raydi, admin pulni o'tkazib, Telegram'da tasdiqlaydi.
"""
from __future__ import annotations

import math
import re

import logging
import os

from sqlalchemy import func, select

from . import compliance
from .db import ApiKey, Bot, Trade, User, WalletReceipt, WalletTx, now  # noqa: F401

log = logging.getLogger("apex.wallet")
AUTO_NAME = "Avto-savdo"
DEPOSIT_KINDS = ("usdt_trc20", "usdt_bep20")
# Yechish faqat kripto manzilga (egasi 2026-12-19): TRC20 «T…» 34 belgi yoki BEP20 «0x…» 42 belgi; oldida tarmoq nomi bo'lishi mumkin.
CRYPTO_ADDR = re.compile(r"^(?:(?:TRC20|BEP20)\s*[:·-]?\s*)?(?:T[1-9A-HJ-NP-Za-km-z]{33}|0x[0-9a-fA-F]{40})$")


def env_f(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


MIN_DEPOSIT = lambda: env_f("WALLET_MIN_DEPOSIT", 20)        # noqa: E731
PREMIUM_MIN = lambda: env_f("WALLET_PREMIUM_MIN", 20)        # noqa: E731  shu balansdan boshlab Premium


def balance(s, user_id: int) -> float:
    return float(s.scalar(select(func.coalesce(func.sum(WalletTx.amount), 0.0))
                          .where(WalletTx.user_id == user_id, WalletTx.status == "done")) or 0.0)


def pending_withdraw(s, user_id: int) -> float:
    return -float(s.scalar(select(func.coalesce(func.sum(WalletTx.amount), 0.0))
                           .where(WalletTx.user_id == user_id, WalletTx.kind == "withdraw", WalletTx.status == "review")) or 0.0)


def wallet_premium(s, user: User | None) -> bool:
    return bool(user) and balance(s, user.id) >= PREMIUM_MIN()


def pool_bot(s) -> Bot | None:
    """Umumiy hisob: admin'ning faol "Avto-savdo" boti (Binance kaliti bilan)."""
    return s.scalar(select(Bot).join(User, Bot.user_id == User.id)
                    .where(User.is_admin.is_(True), Bot.name == AUTO_NAME, Bot.api_key_id.is_not(None)).order_by(Bot.id))


def _pool_equity(s, bot: Bot) -> float | None:
    from .binance import Binance, ExchangeError
    from .security import decrypt
    k = s.get(ApiKey, bot.api_key_id) if bot.api_key_id else None
    if not k:
        return None
    try:
        x = Binance(decrypt(k.key_enc), decrypt(k.secret_enc), testnet=k.testnet)
        x.sync_time()
        return x.summary()["wallet"]
    except (ExchangeError, ValueError, KeyError) as e:
        log.warning("pool balansi olinmadi: %s", e)
        return None


def allocate(s, t: Trade, equity: float | None = None) -> int:
    """Umumiy hisob savdosi yopildi: sof natijani balansi bor foydalanuvchilarga ulush bo'yicha yozadi."""
    bot = pool_bot(s)
    if not bot or t.bot_id != bot.id or t.mode != "live":
        return 0
    if s.scalar(select(func.count()).select_from(WalletTx).where(WalletTx.trade_id == t.id)):
        return 0   # bir marta
    net = (t.realized_pnl or 0.0) - (t.fees or 0.0)
    rows = s.execute(select(WalletTx.user_id, func.sum(WalletTx.amount)).where(WalletTx.status == "done")
                     .group_by(WalletTx.user_id)).all()
    holders = {uid: b for uid, b in rows if b and b > 0}
    if not holders or abs(net) < 1e-9:
        return 0
    total = sum(holders.values())
    cap = equity if equity is not None else _pool_equity(s, bot)
    cap = max(cap or 0.0, total)   # kapital foydalanuvchilar balansidan kam bo'lmaydi
    n = 0
    for uid, b in holders.items():
        part = round(net * b / cap, 4)
        if part:
            s.add(WalletTx(user_id=uid, kind="pnl", method="pool", amount=part, status="done", trade_id=t.id,
                           note=f"{t.symbol} {t.side} · {'foyda' if part > 0 else 'zarar'}", decided=now()))
            n += 1
    log.info("Umumiy hisob #%s: %.2f USDT %s ta balansga taqsimlandi (kapital %.2f)", t.id, net, n, cap)
    return n


def _on_closed(s, t: Trade) -> None:
    if t.bot_id and t.mode == "live" and not compliance.owner_only():      # faqat egasi rejimida savdo uning o'ziniki
        allocate(s, t)


def install() -> None:
    from . import engine
    if _on_closed not in engine.ON_CLOSED:
        engine.ON_CLOSED.append(_on_closed)


# ---------------------------------------------------------------- to'ldirish / yechish
class WalletError(Exception):
    pass


def create_deposit(s, user: User, amount: float, method: str, receipt: str) -> WalletTx:
    from .billing import RECEIPT_RE, providers
    if method not in DEPOSIT_KINDS or method not in providers():
        raise WalletError("Bu to'lov usuli yoqilmagan")
    if not (MIN_DEPOSIT() <= amount <= 100_000):
        raise WalletError(f"Summa kamida ${MIN_DEPOSIT():g} bo'lsin")
    if not isinstance(receipt, str) or len(receipt) > 4_000_000 or not RECEIPT_RE.match(receipt[:80] + "A" if len(receipt) > 80 else receipt):
        raise WalletError("To'lov cheki (rasm yoki PDF) kerak, 3 MB gacha")
    if s.scalar(select(func.count()).select_from(WalletTx).where(WalletTx.user_id == user.id, WalletTx.status == "review")) >= 3:
        raise WalletError("Avvalgi so'rovlaringiz tekshirilmoqda — biroz kuting")
    tx = WalletTx(user_id=user.id, kind="deposit", method=method, amount=round(amount, 2), status="review")
    s.add(tx)
    s.flush()
    s.add(WalletReceipt(tx_id=tx.id, data=receipt))
    return tx


def create_withdraw(s, user: User, amount: float, dest: str) -> WalletTx:
    dest = (dest or "").strip()[:200]
    if not math.isfinite(amount) or amount <= 0:
        raise WalletError("Summani kiriting")
    if not CRYPTO_ADDR.match(dest):
        raise WalletError("USDT manzilini kiriting: TRC20 (T bilan boshlanadi) yoki BEP20 (0x bilan boshlanadi)")
    s.execute(select(User.id).where(User.id == user.id).with_for_update())   # parallel so'rovlar birga balansdan oshmasin
    free = balance(s, user.id) - pending_withdraw(s, user.id)
    if amount > free + 1e-6:
        raise WalletError(f"Yechish mumkin bo'lgan summa: ${free:.2f}")
    tx = WalletTx(user_id=user.id, kind="withdraw", method="manual", amount=-round(amount, 2), status="review", note=dest)
    s.add(tx)
    return tx


def decide(s, tx_id: int, approve: bool) -> WalletTx | None:
    tx = s.get(WalletTx, tx_id)
    if not tx or tx.status != "review" or tx.kind not in ("deposit", "withdraw"):
        return None
    tx.status = "done" if approve else "rejected"
    tx.decided = now()
    return tx


def history(s, user_id: int, limit: int = 40) -> list[dict]:
    rows = s.scalars(select(WalletTx).where(WalletTx.user_id == user_id).order_by(WalletTx.id.desc()).limit(limit))
    out = []
    for x in rows:
        c = x.created if x.created.tzinfo else x.created.replace(tzinfo=__import__("datetime").timezone.utc)
        out.append({"id": x.id, "kind": x.kind, "method": x.method, "amount": round(x.amount, 2), "status": x.status,
                    "note": x.note if x.kind != "withdraw" else "", "created": int(c.timestamp() * 1000)})
    return out
