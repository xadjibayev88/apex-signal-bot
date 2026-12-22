"""Virtual hisob (egasi 2026-12-22): har foydalanuvchiga $100 virtual mablag', signal bo'yicha virtual savdo.

- Birjaga hech narsa yuborilmaydi, Binance va umumiy hisob (wallet) balansiga aralashmaydi, yechib bo'lmaydi.
- Kirish — tugma bosilgan paytdagi haqiqiy bozor narxi. TP / SL signalniki, yelka signalniki (ko'pi bilan MAX_LEVERAGE).
- Hisob-kitob engine.apply_price bilan bir xil: TP'da qisman yopiladi, TP1'dan keyin stop kirish narxiga ko'chadi,
  ochish va yopishda komissiya olinadi. Funding va narx sirpanishi hisobga olinmaydi (ilovada yozilgan).
- Signal yopilsa virtual savdo ham yopiladi. Qoldiq saqlanmaydi: har safar savdolardan hisoblanadi.
"""
from __future__ import annotations

import logging
import math

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from . import billing as bl
from . import engine as eng
from . import main as M
from .binance import ExchangeError
from .db import Session, Signal, User, VirtualAccount, VirtualTrade

log = logging.getLogger("apex.virtual")
router = APIRouter(prefix="/api")

START_USD = 100.0
MIN_MARGIN = 1.0
MAX_OPEN = 5
RESET_BELOW = 5.0      # ochiq savdo yo'q va qoldiq shundan kam bo'lsa, qayta $100 bilan boshlash mumkin
HISTORY = 100


def _err(msg: str, code: int = 400):
    return JSONResponse({"message": msg}, status_code=code)


def _user(request: Request, s) -> User | None:
    return s.get(User, request.session.get("uid") or 0)


def _ms(dt) -> int | None:
    from .spa_api import _ms as ms
    return ms(dt)


def _trades(s, uid: int, rnd: int) -> list[VirtualTrade]:
    return list(s.scalars(select(VirtualTrade).where(VirtualTrade.user_id == uid, VirtualTrade.round == rnd).order_by(VirtualTrade.id)))


def summary(trades: list[VirtualTrade]) -> dict:
    """Savdolardan hisob holati. free — yangi savdoga ishlatsa bo'ladigan qism."""
    cash = START_USD + sum((t.realized_pnl or 0.0) - (t.fees or 0.0) for t in trades)
    opened = [t for t in trades if t.status == "open"]
    used = sum(t.margin * t.qty_open / t.qty for t in opened if t.qty)
    upnl = sum(t.unrealized for t in opened)
    return {"equity": max(0.0, cash + upnl), "free": max(0.0, cash - used), "used": used, "upnl": upnl, "open": len(opened)}


def _row(t: VirtualTrade) -> dict:
    return {"id": t.id, "signal": t.signal_id, "base": M.coin_base(t.symbol), "side": t.side, "leverage": t.leverage,
            "margin": round(t.margin, 2), "entry": t.entry_price, "price": t.last_price, "stop": t.stop, "tp": t.tp_hit,
            "open": t.status == "open", "pnl": round(t.pnl, 2), "pct": round(t.pnl_pct, 1), "note": t.note or "",
            "created": _ms(t.created), "closed": _ms(t.closed)}


def payload(s, uid: int) -> dict:
    acc = s.get(VirtualAccount, uid)
    trades = _trades(s, uid, acc.round) if acc else []
    st = summary(trades)
    done = sorted((t for t in trades if t.status == "closed"), key=lambda t: (_ms(t.closed) or 0, t.id))
    curve, v = [], START_USD
    if trades:
        curve.append({"t": _ms(trades[0].created), "v": START_USD})
    for t in done:
        v += t.pnl
        curve.append({"t": _ms(t.closed), "v": round(v, 2)})
    opened = [t for t in trades if t.status == "open"]
    return {"start": START_USD, "round": acc.round if acc else 1, "equity": round(st["equity"], 2),
            "free": round(st["free"], 2), "used": round(st["used"], 2), "upnl": round(st["upnl"], 2),
            "maxOpen": MAX_OPEN, "minMargin": MIN_MARGIN, "feePct": eng.FEE * 100, "maxLeverage": eng.MAX_LEVERAGE,
            "canReset": bool(acc) and not opened and st["equity"] < RESET_BELOW,
            "n": len(done), "w": sum(t.pnl > 0 for t in done), "l": sum(t.pnl < 0 for t in done),
            "fees": round(sum(t.fees or 0.0 for t in trades), 2), "curve": curve[-200:],
            "signals": [t.signal_id for t in trades],
            "trades": [_row(t) for t in [*reversed(opened), *reversed(done)][:HISTORY]]}


def _account(s, uid: int) -> VirtualAccount:
    """Hisob qatori, qulflangan holda: bir vaqtda kelgan ikki so'rov bitta pulni ikki marta ishlata olmaydi."""
    q = select(VirtualAccount).where(VirtualAccount.user_id == uid).with_for_update()
    acc = s.scalar(q)
    if acc is None:
        try:
            with s.begin_nested():
                s.add(VirtualAccount(user_id=uid, round=1))
        except IntegrityError:
            pass
        acc = s.scalar(q)
    return acc


@router.get("/virtual")
def virtual_get(request: Request, s=Depends(M.db)):
    u = _user(request, s)
    return payload(s, u.id) if u else _err("Avval kiring", 401)


@router.post("/virtual/open")
def virtual_open(request: Request, b: dict = Body(default={}), s=Depends(M.db)):
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    try:
        amount, sid = float(b.get("amount")), int(b.get("signal"))
    except (TypeError, ValueError, OverflowError):
        return _err("Summa noto'g'ri")
    if not math.isfinite(amount) or amount < MIN_MARGIN:
        return _err(f"Kamida ${MIN_MARGIN:g}")
    amount = math.floor(amount * 100 + 1e-6) / 100
    sig = s.get(Signal, sid)
    if not sig:
        return _err("Signal topilmadi", 404)
    if sig.premium and not bl.is_premium(s, u):
        return _err("Bu Premium signal", 403)
    if sig.closed is not None:
        return _err("Signal allaqachon yopilgan", 409)
    if sig.status != "open":
        return _err("Signal birinchi targetga yetgan, endi kirish kech", 409)
    try:
        price = eng.public.mark_price(sig.symbol)
        lev = max(1, min(sig.leverage, eng.MAX_LEVERAGE))
        targets = eng.validate(sig.side, price, sig.stop, list(sig.targets), lev)
    except ExchangeError:
        return _err("Bozor narxini olib bo'lmadi. Birozdan keyin qayta urining.", 503)
    except eng.TradeError as e:
        return _err(str(e), 409)
    acc = _account(s, u.id)
    trades = _trades(s, u.id, acc.round)
    if any(t.signal_id == sig.id for t in trades):
        return _err("Bu signal virtual hisobingizda allaqachon ochilgan", 409)
    st = summary(trades)
    if st["open"] >= MAX_OPEN:
        return _err(f"Bir vaqtda ko'pi bilan {MAX_OPEN} ta virtual savdo ochiladi", 409)
    fee = amount * lev * eng.FEE
    if amount + fee > st["free"] + 1e-9:
        return _err("Virtual mablag' yetarli emas: summa va komissiya bo'sh qoldiqdan oshmasin", 409)
    qty = amount * lev / price
    s.add(VirtualTrade(user_id=u.id, signal_id=sig.id, round=acc.round, symbol=sig.symbol, side=sig.side, leverage=lev,
                       entry_price=price, qty=qty, qty_open=qty, margin=amount, stop=sig.stop,
                       targets=[[t, w] for t, w in zip(targets, eng.default_split(len(targets)))],
                       tp_hit=0, breakeven_after_tp1=True, status="open", realized_pnl=0.0, fees=fee, last_price=price))
    try:
        s.commit()
    except IntegrityError:      # tugma ikki marta bosilgan
        s.rollback()
        return _err("Bu signal virtual hisobingizda allaqachon ochilgan", 409)
    return payload(s, u.id)


@router.post("/virtual/reset")
def virtual_reset(request: Request, s=Depends(M.db)):
    """Mablag' tugaganda yangi $100. Eski savdolar o'chirilmaydi — keyingi bosqich (round) boshlanadi."""
    u = _user(request, s)
    if not u:
        return _err("Avval kiring", 401)
    acc = _account(s, u.id)
    st = summary(_trades(s, u.id, acc.round))
    if st["open"] or st["equity"] >= RESET_BELOW:
        return _err(f"Qayta boshlash faqat ochiq savdo qolmaganda va qoldiq ${RESET_BELOW:g} dan kam bo'lganda mumkin", 409)
    from .db import now
    acc.round, acc.started = acc.round + 1, now()
    s.commit()
    return payload(s, u.id)


def tick() -> None:
    """Ochiq virtual savdolarni bozor narxi bo'yicha yuritadi; signali yopilganlarini yopadi."""
    with Session() as s:
        trades = list(s.scalars(select(VirtualTrade).where(VirtualTrade.status == "open")))
        if not trades:
            return
        try:
            prices = eng.public.all_mark_prices()
        except ExchangeError as e:
            log.warning("virtual narxlar olinmadi: %s", e)
            return
        ids = {t.signal_id for t in trades}
        live = set(s.scalars(select(Signal.id).where(Signal.id.in_(ids), Signal.closed.is_(None))))
        for t in trades:
            p = prices.get(t.symbol)
            if p is not None:
                eng.apply_price(s, t, p)
            if t.status == "open" and t.signal_id not in live:   # signal yopilgan (yoki bazadan olingan)
                eng._close_part(s, t, t.qty_open, p or t.last_price)
                t.note = f"TP{t.tp_hit}, qolgani signal bilan yopildi" if t.tp_hit else "signal bilan yopildi"
        s.commit()
