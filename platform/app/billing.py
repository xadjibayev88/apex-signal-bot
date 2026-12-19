"""ApexTrader Premium obunasi: Payme (Merchant API, JSON-RPC), Click (SHOP API prepare/complete),
Uzcard/Humo va Visa kartaga o'tkazma (chek + admin tasdig'i).

Mantiq GoTopic billing modulidan (server/billing.ts) ko'chirilgan: protokol javoblari va xato kodlari o'sha.
Har bir to'lov usuli faqat uning kalitlari muhitda bo'lsa yoqiladi. Kalitlar kodga yozilmaydi.
Narxlar dollarda; Payme/Click uchun so'mga USD_RATE kursi bilan o'giriladi.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from .db import Order, Receipt, Subscription, User

log = logging.getLogger("apex.billing")

PLANS = {
    "month": {"id": "month", "name": "Premium — 1 oy", "label": "1 oy", "days": 30, "usd": 9.0, "old_usd": 19.0, "period": "oy"},
    "quarter": {"id": "quarter", "name": "Premium — 3 oy", "label": "3 oy", "days": 90, "usd": 24.0, "old_usd": 57.0, "period": "3 oy"},
    "year": {"id": "year", "name": "Premium — 1 yil", "label": "1 yil", "days": 365, "usd": 79.0, "old_usd": 228.0, "period": "yil"},
}
PAYME_TIMEOUT_MS = 12 * 3600_000
RECEIPT_RE = re.compile(r"^data:(image/(png|jpe?g|webp|heic)|application/pdf);base64,[A-Za-z0-9+/=]+$")


def env(name: str) -> str:
    return os.environ.get(name, "").strip()


def now_ms() -> int:
    return int(time.time() * 1000)


# Narx oshishi (egasi buyrug'i, 2026-12-11): 25-dekabr 00:00 (Toshkent) dan barcha tariflar 2 barobar.
# PRICE_HIKE_AT (ISO vaqt) va PRICE_HIKE_FACTOR bilan o'zgartiriladi; PRICE_HIKE_FACTOR=1 — o'chiradi.
def hike_at() -> int:
    try:
        return int(datetime.fromisoformat(env("PRICE_HIKE_AT") or "2026-12-25T00:00:00+05:00").timestamp() * 1000)
    except ValueError:
        return int(datetime.fromisoformat("2026-12-25T00:00:00+05:00").timestamp() * 1000)


def hike_factor() -> float:
    try:
        return float(env("PRICE_HIKE_FACTOR")) or 2.0
    except ValueError:
        return 2.0


def hike_active(at_ms: int | None = None) -> bool:
    return hike_factor() != 1 and (now_ms() if at_ms is None else at_ms) >= hike_at()


def _mult(at_ms: int | None = None) -> float:
    return hike_factor() if hike_active(at_ms) else 1.0


def price_usd(plan: str, at_ms: int | None = None) -> float:
    try:
        v = float(env(f"PRICE_USD_{plan.upper()}"))
        base = v if v > 0 else PLANS[plan]["usd"]
    except ValueError:
        base = PLANS[plan]["usd"]
    return round(base * _mult(at_ms), 2)


def old_usd(plan: str, at_ms: int | None = None) -> float:
    return round(PLANS[plan]["old_usd"] * _mult(at_ms), 2)


def usd_rate() -> float:
    try:
        return float(env("USD_RATE")) or 12_800.0
    except ValueError:
        return 12_800.0


def price_uzs(plan: str) -> int:
    """Payme/Click uchun so'mdagi narx (1 000 so'mga yaxlitlangan)."""
    return int(round(price_usd(plan) * usd_rate() / 1000) * 1000)


def per_month(plan: str) -> float:
    return round(price_usd(plan) / (PLANS[plan]["days"] / 30), 2)


CRYPTO_PROVIDERS = ("usdt_trc20", "usdt_bep20")


def providers() -> list[str]:
    out = []
    if env("PAYME_MERCHANT_ID") and env("PAYME_KEY"):
        out.append("payme")
    if env("CLICK_SERVICE_ID") and env("CLICK_MERCHANT_ID") and env("CLICK_SECRET_KEY"):
        out.append("click")
    if env("PAYNET_SERVICE_ID") and env("PAYNET_USERNAME") and env("PAYNET_PASSWORD"):
        out.append("paynet")
    if env("PAY_CARD_NUMBER"):
        out.append("card")
    if env("PAY_VISA_NUMBER"):
        out.append("visa")
    if env("PAY_VISAUZS_NUMBER"):
        out.append("visauzs")
    if env("PAY_USDT_TRC20"):
        out.append("usdt_trc20")
    if env("PAY_USDT_BEP20"):
        out.append("usdt_bep20")
    # Egasi (2026-12-19): ilovada faqat kripto to'lov (USDT va Binance orqali). Karta/Payme/Click o'chirilgan.
    # PAY_CRYPTO_ONLY=0 bo'lsa eski usullar qaytadi (sinov va kelajak uchun).
    if env("PAY_CRYPTO_ONLY") == "0":
        return out
    return [p for p in out if p in CRYPTO_PROVIDERS]


RECEIPT_KINDS = ("card", "visa", "visauzs", "usdt_trc20", "usdt_bep20")   # chek/skrinshot bilan, admin tasdiqlaydi


def plans_payload() -> dict:
    base = per_month("month")
    plans = []
    for pid, p in PLANS.items():
        full = round(base * p["days"] / 30, 2)
        save = round((1 - price_usd(pid) / full) * 100) if full else 0
        plans.append({**p, "usd": price_usd(pid), "old_usd": old_usd(pid), "uzs": price_uzs(pid), "per_month": per_month(pid), "save": max(0, save)})
    return {
        "hike": {"at": hike_at(), "factor": hike_factor()} if hike_factor() != 1 and now_ms() < hike_at() else None,
        "plans": plans, "providers": providers(), "usd_rate": usd_rate(),
        "card": {"number": env("PAY_CARD_NUMBER"), "owner": env("PAY_CARD_OWNER"), "bank": env("PAY_CARD_BANK")} if env("PAY_CARD_NUMBER") else None,
        "visauzs": {"number": env("PAY_VISAUZS_NUMBER"), "owner": env("PAY_VISAUZS_OWNER") or env("PAY_CARD_OWNER"),
                    "bank": env("PAY_VISAUZS_BANK") or "VISA · UZS"} if env("PAY_VISAUZS_NUMBER") else None,
        "visa": {"number": env("PAY_VISA_NUMBER"), "owner": env("PAY_VISA_OWNER") or env("PAY_CARD_OWNER"),
                 "bank": env("PAY_VISA_BANK") or "VISA"} if env("PAY_VISA_NUMBER") else None,
    }


# ---------------------------------------------------------------- obuna
def _utc(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def active_plan(s, user: User | None) -> dict:
    """{'plan': 'free'|'month'|..., 'expires_at': datetime|None, 'premium': bool}. Adminlar doim Premium."""
    if user is None:
        return {"plan": "free", "expires_at": None, "premium": False}
    if user.is_admin:
        return {"plan": "admin", "expires_at": None, "premium": True}
    sub = s.get(Subscription, user.id)
    exp = _utc(sub.expires_at) if sub else None
    if not sub or exp <= datetime.now(timezone.utc):
        return {"plan": "free", "expires_at": None, "premium": False}
    return {"plan": sub.plan, "expires_at": exp, "premium": True}


def free_for_all() -> bool:
    """Egasi (2026-12-19): Premium olib tashlandi — hamma imkoniyat bepul. APEX_FREE_ALL=0 eski tartibni qaytaradi."""
    return env("APEX_FREE_ALL") != "0"


def is_premium(s, user: User | None) -> bool:
    if free_for_all():
        return True
    if active_plan(s, user)["premium"]:
        return True
    from .wallet import wallet_premium   # balansni to'ldirganlar ham Premium
    return wallet_premium(s, user)


_grant_hook = None


def on_grant(fn) -> None:
    global _grant_hook
    _grant_hook = fn


def grant(s, order: Order) -> bool:
    """Buyurtmani to'langan deb belgilaydi va obunani uzaytiradi. Idempotent."""
    if order.status not in ("pending", "review"):
        return False
    now = datetime.now(timezone.utc)
    order.status, order.paid_at = "paid", now
    sub = s.get(Subscription, order.user_id)
    cur_exp = _utc(sub.expires_at) if sub else None
    base = cur_exp if cur_exp and cur_exp > now else now
    plan = order.plan
    if sub and cur_exp and cur_exp > now and PLANS.get(sub.plan, {}).get("days", 0) > PLANS[order.plan]["days"]:
        plan = sub.plan
    if sub is None:
        sub = Subscription(user_id=order.user_id, plan=plan, expires_at=base)
        s.add(sub)
    sub.plan, sub.expires_at = plan, base + timedelta(days=PLANS[order.plan]["days"])
    try:
        if _grant_hook:
            _grant_hook(order)
    except Exception:  # xabar yetmasa ham obuna yoqiladi
        log.exception("grant hook")
    return True


# ---------------------------------------------------------------- buyurtmalar
class BillingError(ValueError):
    pass


def create_order(s, user: User, plan: str, provider: str, origin: str) -> tuple[Order, str]:
    if plan not in PLANS or provider not in ("payme", "click", "paynet"):
        raise BillingError("Tarif yoki to'lov usuli noto'g'ri")
    if provider not in providers():
        raise BillingError("Bu to'lov usuli hozircha yoqilmagan")
    o = Order(user_id=user.id, plan=plan, provider=provider, amount_usd=price_usd(plan), amount_uzs=price_uzs(plan))
    s.add(o)
    s.flush()
    back = f"{origin.rstrip('/')}/#/premium?paid={o.id}"
    if provider == "payme":
        host = "https://checkout.test.paycom.uz" if env("PAYME_TEST") == "1" else "https://checkout.paycom.uz"
        params = f"m={env('PAYME_MERCHANT_ID')};ac.order_id={o.id};a={o.amount_uzs * 100};c={back};l=uz"
        return o, f"{host}/{base64.b64encode(params.encode()).decode()}"
    if provider == "paynet":
        # Avval buyurtma sahifasiga qaytamiz: u yerda buyurtma raqami ko'rinadi va telefonda Paynet ilovasi o'zi ochiladi.
        return o, back
    q = urllib.parse.urlencode({"service_id": env("CLICK_SERVICE_ID"), "merchant_id": env("CLICK_MERCHANT_ID"),
                                "amount": o.amount_uzs, "transaction_param": o.id, "return_url": back})
    return o, f"https://my.click.uz/services/pay?{q}"


PAYNET_APP_STORE = "https://apps.apple.com/uz/app/id1307888692"
PAYNET_PLAY_STORE = "https://play.google.com/store/search?q=paynet&c=apps"


def paynet_link(o: Order) -> str:
    """Paynet ilovasini ochadigan havola. Format paytechuz kutubxonasidan: app.paynet.uz/?m=<merchant>&c=<buyurtma>&a=<tiyin>.
    PAYNET_MERCHANT_ID bo'lmasa, ilovaning bosh sahifasi ochiladi va foydalanuvchi buyurtma raqamini o'zi kiritadi."""
    m = env("PAYNET_MERCHANT_ID")
    if not m:
        return "https://app.paynet.uz/"
    return "https://app.paynet.uz/?" + urllib.parse.urlencode({"m": m, "c": o.id, "a": o.amount_uzs * 100})


def create_card_order(s, user: User, plan: str, receipt: str, kind: str) -> Order:
    if plan not in PLANS:
        raise BillingError("Tarif noto'g'ri")
    if kind not in RECEIPT_KINDS or kind not in providers():
        raise BillingError("Bu to'lov usuli yoqilmagan")
    if not isinstance(receipt, str) or len(receipt) > 4_000_000 or not RECEIPT_RE.match(receipt[:80] + "A" if len(receipt) > 80 else receipt):
        raise BillingError("Chek rasmi (yoki PDF) kerak, 3 MB gacha")
    pending = s.scalar(select(func.count()).select_from(Order).where(Order.user_id == user.id, Order.status == "review")) or 0
    if pending >= 3:
        raise BillingError("Avvalgi cheklaringiz tekshirilmoqda — biroz kuting")
    o = Order(user_id=user.id, plan=plan, provider=kind, amount_usd=price_usd(plan), amount_uzs=price_uzs(plan), status="review")
    s.add(o)
    s.flush()
    s.add(Receipt(order_id=o.id, data=receipt))
    notify_admin(f"🧾 Yangi chek: #{o.id} · {user.email} · {PLANS[plan]['label']} · ${o.amount_usd:g} ({kind}). Admin panelda tasdiqlang.")
    if receipt_hook:
        receipt_hook(o.id)
    return o


def decide_order(s, order_id: int, approve: bool) -> bool:
    o = s.get(Order, order_id)
    if not o or o.provider not in RECEIPT_KINDS or o.status != "review":
        return False
    if approve:
        return grant(s, o)
    o.status = "rejected"
    return True


receipt_hook = None   # main.py: chekni Telegram botdagi adminlarga rasm va tugmalar bilan yuboradi


def notify_admin(text: str) -> None:
    """ADMIN_BOT_TOKEN + ADMIN_CHAT_ID bo'lsa, adminga Telegram xabar yuboradi (bo'lmasa jim)."""
    tok, chat = env("ADMIN_BOT_TOKEN"), env("ADMIN_CHAT_ID")
    if not (tok and chat):
        return
    try:
        data = urllib.parse.urlencode({"chat_id": chat, "text": text}).encode()
        urllib.request.urlopen(f"https://api.telegram.org/bot{tok}/sendMessage", data=data, timeout=10).read()
    except Exception as e:  # noqa: BLE001
        log.warning("admin xabari yuborilmadi: %s", type(e).__name__)


# ---------------------------------------------------------------- Payme Merchant API
def _perr(code: int, uz: str, data: str | None = None) -> dict:
    e = {"code": code, "message": {"uz": uz, "ru": uz, "en": uz}}
    if data:
        e["data"] = data
    return e


def payme_authorized(header: str | None) -> bool:
    key = env("PAYME_KEY")
    if not key:
        return False
    expected = "Basic " + base64.b64encode(f"Paycom:{key}".encode()).decode()
    return hmac.compare_digest((header or "").encode(), expected.encode())


PAYME_AUTH_ERROR = _perr(-32504, "Ruxsat yo'q")
PAYME_INTERNAL_ERROR = _perr(-32400, "Ichki xato")


def _ptx(o: Order) -> dict:
    return {"create_time": int(o.tx_create or 0), "perform_time": int(o.tx_perform or 0), "cancel_time": int(o.tx_cancel or 0),
            "transaction": str(o.id), "state": int(o.tx_state or 0), "reason": None if o.tx_reason is None else int(o.tx_reason)}


def _payme_order(s, params: dict):
    try:
        oid = int((params.get("account") or {}).get("order_id"))
    except (TypeError, ValueError):
        oid = None
    o = s.get(Order, oid) if oid else None
    if not o or o.provider != "payme":
        return None, _perr(-31050, "Buyurtma topilmadi", "order_id")
    if o.status != "pending":
        return None, _perr(-31051, "Buyurtma to'langan yoki bekor qilingan", "order_id")
    try:
        if int(params.get("amount")) != o.amount_uzs * 100:
            return None, _perr(-31001, "Summa noto'g'ri")
    except (TypeError, ValueError):
        return None, _perr(-31001, "Summa noto'g'ri")
    return o, None


def _by_tx(s, tx_id: str) -> Order | None:
    return s.scalar(select(Order).where(Order.tx_id == tx_id))


def payme(s, method: str, params: dict) -> dict:
    if method == "CheckPerformTransaction":
        o, err = _payme_order(s, params)
        return {"error": err} if err else {"result": {"allow": True}}
    if method == "CreateTransaction":
        ex = _by_tx(s, f"payme:{params.get('id')}")
        if ex:
            if int(ex.tx_state or 0) != 1:
                return {"error": _perr(-31008, "Tranzaksiyani bajarib bo'lmaydi")}
            if now_ms() - int(ex.tx_time or 0) > PAYME_TIMEOUT_MS:
                ex.tx_state, ex.tx_cancel, ex.tx_reason, ex.status = -1, now_ms(), 4, "cancelled"
                return {"error": _perr(-31008, "Tranzaksiya muddati o'tgan")}
            return {"result": {"create_time": int(ex.tx_create), "transaction": str(ex.id), "state": 1}}
        o, err = _payme_order(s, params)
        if err:
            return {"error": err}
        if o.tx_id and int(o.tx_state or 0) == 1:
            return {"error": _perr(-31050, "Buyurtma boshqa tranzaksiyada kutilmoqda", "order_id")}
        t = now_ms()
        o.tx_id, o.tx_state, o.tx_time, o.tx_create = f"payme:{params.get('id')}", 1, int(params.get("time") or t), t
        return {"result": {"create_time": t, "transaction": str(o.id), "state": 1}}
    if method == "PerformTransaction":
        o = _by_tx(s, f"payme:{params.get('id')}")
        if not o:
            return {"error": _perr(-31003, "Tranzaksiya topilmadi")}
        if int(o.tx_state or 0) == 2:
            return {"result": {"transaction": str(o.id), "perform_time": int(o.tx_perform), "state": 2}}
        if int(o.tx_state or 0) != 1:
            return {"error": _perr(-31008, "Tranzaksiyani bajarib bo'lmaydi")}
        if now_ms() - int(o.tx_time or 0) > PAYME_TIMEOUT_MS:
            o.tx_state, o.tx_cancel, o.tx_reason, o.status = -1, now_ms(), 4, "cancelled"
            return {"error": _perr(-31008, "Tranzaksiya muddati o'tgan")}
        t = now_ms()
        o.tx_state, o.tx_perform = 2, t
        grant(s, o)
        return {"result": {"transaction": str(o.id), "perform_time": t, "state": 2}}
    if method == "CancelTransaction":
        o = _by_tx(s, f"payme:{params.get('id')}")
        if not o:
            return {"error": _perr(-31003, "Tranzaksiya topilmadi")}
        if int(o.tx_state or 0) == 1:
            t = now_ms()
            o.tx_state, o.tx_cancel, o.status = -1, t, "cancelled"
            o.tx_reason = int(params.get("reason")) if str(params.get("reason", "")).lstrip("-").isdigit() else None
            return {"result": {"transaction": str(o.id), "cancel_time": t, "state": -1}}
        if int(o.tx_state or 0) == 2:
            return {"error": _perr(-31007, "Xizmat ko'rsatilgan, bekor qilib bo'lmaydi")}
        return {"result": {"transaction": str(o.id), "cancel_time": int(o.tx_cancel or 0), "state": int(o.tx_state or 0)}}
    if method == "CheckTransaction":
        o = _by_tx(s, f"payme:{params.get('id')}")
        return {"result": _ptx(o)} if o else {"error": _perr(-31003, "Tranzaksiya topilmadi")}
    if method == "GetStatement":
        rows = s.scalars(select(Order).where(Order.provider == "payme", Order.tx_id.is_not(None),
                                             Order.tx_time.between(int(params.get("from") or 0), int(params.get("to") or 0)))
                         .order_by(Order.tx_time))
        return {"result": {"transactions": [{"id": o.tx_id[6:], "time": int(o.tx_time), "amount": o.amount_uzs * 100,
                                             "account": {"order_id": str(o.id)}, **_ptx(o)} for o in rows]}}
    return {"error": _perr(-32601, "Metod topilmadi")}


# ---------------------------------------------------------------- Click SHOP API
def click(s, body: dict, action: int) -> dict:
    def reply(error: int, note: str, **extra) -> dict:
        return {"click_trans_id": body.get("click_trans_id"), "merchant_trans_id": body.get("merchant_trans_id"),
                "error": error, "error_note": note, **extra}

    key = env("CLICK_SECRET_KEY")
    if action == 0:
        base = f"{body.get('click_trans_id')}{body.get('service_id')}{key}{body.get('merchant_trans_id')}{body.get('amount')}{body.get('action')}{body.get('sign_time')}"
    else:
        base = (f"{body.get('click_trans_id')}{body.get('service_id')}{key}{body.get('merchant_trans_id')}"
                f"{body.get('merchant_prepare_id')}{body.get('amount')}{body.get('action')}{body.get('sign_time')}")
    sign = body.get("sign_string") or ""
    if not key or not sign or not hmac.compare_digest(hashlib.md5(base.encode()).hexdigest(), sign) \
            or body.get("service_id") != env("CLICK_SERVICE_ID"):
        return reply(-1, "SIGN CHECK FAILED")
    if str(body.get("action")) != str(action):
        return reply(-3, "Action not found")
    try:
        oid = int(body.get("merchant_trans_id"))
    except (TypeError, ValueError):
        oid = None
    o = s.get(Order, oid) if oid else None
    if not o or o.provider != "click":
        return reply(-5, "Order not found")
    if o.status == "paid":
        return reply(-4, "Already paid")
    if o.status != "pending":
        return reply(-9, "Transaction cancelled")
    try:
        if abs(float(body.get("amount")) - o.amount_uzs) > 0.009:
            return reply(-2, "Incorrect parameter amount")
    except (TypeError, ValueError):
        return reply(-2, "Incorrect parameter amount")
    if action == 0:
        o.tx_id, o.tx_state, o.tx_time = f"click:{body.get('click_trans_id')}", 1, now_ms()
        return reply(0, "Success", merchant_prepare_id=o.id)
    if str(body.get("merchant_prepare_id")) != str(o.id) or o.tx_id != f"click:{body.get('click_trans_id')}":
        return reply(-6, "Transaction does not exist")
    try:
        failed = int(body.get("error") or 0) < 0
    except ValueError:
        failed = True
    if failed:
        o.status, o.tx_state, o.tx_cancel = "cancelled", -1, now_ms()
        return reply(-9, "Transaction cancelled")
    o.tx_state, o.tx_perform = 2, now_ms()
    grant(s, o)
    return reply(0, "Success", merchant_confirm_id=o.id)


# ---------------------------------------------------------------- Paynet UWS (JSON-RPC 2.0, provider tomoni)
# Qo'llanma: paynet.uz/developer-guide (UWS v3.4). Summalar tiyinda, vaqt GMT+5 "YYYY-MM-dd HH:mm:ss".
# Paynet foydalanuvchi o'z ilovasida kiritgan buyurtma raqamini fields.<PAYNET_FIELD> (standart "order_id") da yuboradi.
PAYNET_NETS = ("213.230.106.112/28", "213.230.65.80/28")
UZT = timezone(timedelta(hours=5))


def paynet_ip_ok(ip: str | None) -> bool:
    if env("PAYNET_SKIP_IP") == "1":
        return True
    import ipaddress
    try:
        a = ipaddress.ip_address((ip or "").strip())
    except ValueError:
        return False
    return any(a in ipaddress.ip_network(n) for n in PAYNET_NETS)


def paynet_authorized(header: str | None) -> bool:
    user, pw = env("PAYNET_USERNAME"), env("PAYNET_PASSWORD")
    if not (user and pw):
        return False
    expected = "Basic " + base64.b64encode(f"{user}:{pw}".encode()).decode()
    return hmac.compare_digest((header or "").encode(), expected.encode())


def _uzt(ms: int | None = None) -> str:
    dt = datetime.now(UZT) if ms is None else datetime.fromtimestamp(ms / 1000, UZT)
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _parse_uzt(v: str) -> int:
    for fmt in ("%Y-%m-%d %H:%M:%S",):
        try:
            return int(datetime.strptime(v, fmt).replace(tzinfo=UZT).timestamp() * 1000)
        except (TypeError, ValueError):
            pass
    raise ValueError(v)


def _nerr(code: int, msg: str) -> dict:
    return {"error": {"code": code, "message": msg}}


def _paynet_order(s, params: dict) -> Order | None:
    raw = (params.get("fields") or {}).get(env("PAYNET_FIELD") or "order_id")
    try:
        oid = int(str(raw).strip().lstrip("#"))
    except (TypeError, ValueError):
        return None
    o = s.get(Order, oid)
    return o if o and o.provider == "paynet" else None


def _revoke(s, o: Order) -> None:
    sub = s.get(Subscription, o.user_id)
    if sub:
        sub.expires_at = _utc(sub.expires_at) - timedelta(days=PLANS[o.plan]["days"])


def paynet(s, method: str, params: dict) -> dict:
    if not isinstance(params, dict):
        return _nerr(-32602, "Missing params")
    if method in ("GetInformation", "PerformTransaction", "CheckTransaction", "CancelTransaction", "GetStatement"):
        if str(params.get("serviceId")) != env("PAYNET_SERVICE_ID"):
            return _nerr(305, "Service not found")
    if method == "GetInformation":
        o = _paynet_order(s, params)
        if not o:
            return _nerr(302, "Client not found")
        if o.status != "pending":
            return _nerr(302, "Order already paid or cancelled")
        return {"result": {"status": 0, "timestamp": _uzt(), "fields": {
            "order_id": o.id, "plan": PLANS[o.plan]["name"], "amount": o.amount_uzs * 100}}}
    if method == "PerformTransaction":
        try:
            txid, amount = int(params.get("transactionId")), int(params.get("amount"))
        except (TypeError, ValueError):
            return _nerr(411, "Required parameter missing")
        if _by_tx(s, f"paynet:{txid}"):
            return _nerr(201, "Transaction already exists")
        o = _paynet_order(s, params)
        if not o:
            return _nerr(302, "Client not found")
        if o.status != "pending":
            return _nerr(302, "Order already paid or cancelled")
        if amount != o.amount_uzs * 100:
            return _nerr(413, "Invalid amount")
        t = now_ms()
        o.tx_id, o.tx_state, o.tx_time, o.tx_perform = f"paynet:{txid}", 1, t, t
        grant(s, o)
        return {"result": {"providerTrnId": o.id, "timestamp": _uzt(t), "fields": {}}}
    if method == "CheckTransaction":
        try:
            txid = int(params.get("transactionId"))
        except (TypeError, ValueError):
            return _nerr(411, "Required parameter missing")
        o = _by_tx(s, f"paynet:{txid}")
        if not o:
            return {"result": {"providerTrnId": 0, "timestamp": _uzt(), "transactionState": 3}}
        return {"result": {"providerTrnId": o.id, "timestamp": _uzt(o.tx_perform),
                           "transactionState": 2 if o.status == "cancelled" else 1}}
    if method == "CancelTransaction":
        try:
            txid = int(params.get("transactionId"))
        except (TypeError, ValueError):
            return _nerr(411, "Required parameter missing")
        o = _by_tx(s, f"paynet:{txid}")
        if not o:
            return _nerr(203, "Transaction not found")
        if o.status == "cancelled":
            return _nerr(202, "Transaction already cancelled")
        t = now_ms()
        if o.status == "paid":
            _revoke(s, o)
        o.status, o.tx_state, o.tx_cancel = "cancelled", 2, t
        return {"result": {"providerTrnId": o.id, "timestamp": _uzt(t), "transactionState": 2}}
    if method == "GetStatement":
        try:
            a, b = _parse_uzt(params.get("dateFrom")), _parse_uzt(params.get("dateTo"))
        except ValueError:
            return _nerr(414, "Invalid date/time format")
        rows = s.scalars(select(Order).where(Order.provider == "paynet", Order.status == "paid",
                                             Order.tx_perform.between(a, b)).order_by(Order.tx_perform))
        return {"result": {"statements": [{"amount": o.amount_uzs * 100, "transactionId": int(o.tx_id.split(":", 1)[1]),
                                           "providerTrnId": o.id, "timestamp": _uzt(o.tx_perform)} for o in rows]}}
    return _nerr(-32601, "Method not found")
