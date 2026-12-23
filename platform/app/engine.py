"""Savdo dvigateli: pozitsiya ochish (paper / live), narxlarni kuzatish, stop va targetlarni ishlatish.

Paper rejimda birjaga hech narsa yuborilmaydi: narx Binance'ning ochiq API'sidan olinadi, hisob virtual balansda.
Live rejim faqat LIVE_TRADING_ENABLED=1 bo'lsa va foydalanuvchi kaliti ulangan bo'lsa ishlaydi.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select

from . import compliance, copyset, guard, journal, monitor
from .binance import WEIGHT_CAP, Binance, ExchangeError, used_weight
from .db import ApiKey, Bot, Session, Signal, Trade, User, now
from .security import decrypt
from .sizing import SizeError, d, floor_step, round_tick, split_targets

log = logging.getLogger("apex.engine")

FEE = 0.0004            # Binance Futures taker komissiyasi (taxminan)
NO_STOP = "XAVF"
LIQ_BUFFER = 0.9        # marjaning 90% yo'qolsa paper pozitsiya likvidatsiya qilinadi
TICK_SECONDS = int(os.environ.get("ENGINE_TICK_SECONDS", "5"))
MAX_LEVERAGE = int(os.environ.get("MAX_LEVERAGE", "20"))

from .market import PublicMarket, Universe  # noqa: E402

public = PublicMarket()  # kalitsiz ochiq narxlar, bir nechta manba (Binance bloklangan regionda ham ishlaydi)
universe = Universe(public)


class TradeError(ValueError):
    pass


def paper_enabled() -> bool:
    """Virtual (paper) savdo: standart holatda o'chiq — ilova haqiqiy signallar uchun."""
    return os.environ.get("PAPER_TRADING", "0") == "1"


def live_enabled() -> bool:
    return os.environ.get("LIVE_TRADING_ENABLED", "0") == "1"


def default_split(n: int) -> list[float]:
    return {1: [100], 2: [60, 40], 3: [50, 30, 20], 4: [40, 30, 20, 10]}.get(n) or [round(100 / n, 4)] * n


def validate(side: str, price: float, stop: float, targets: list[float], leverage: int) -> list[float]:
    """Mantiqiy tekshiruv. Targetlar tartiblangan holda qaytadi."""
    if side not in ("LONG", "SHORT"):
        raise TradeError("yo'nalish LONG yoki SHORT bo'lishi kerak")
    if not 1 <= leverage <= MAX_LEVERAGE:
        raise TradeError(f"yelka 1 dan {MAX_LEVERAGE} gacha")
    if not targets:
        raise TradeError("kamida bitta target kerak")
    if side == "LONG":
        if stop >= price:
            raise TradeError("LONG: stop joriy narxdan past bo'lishi kerak")
        if any(t <= price for t in targets):
            raise TradeError("LONG: narx allaqachon target(lar)dan o'tgan yoki target narxdan past")
        targets = sorted(targets)
    else:
        if stop <= price:
            raise TradeError("SHORT: stop joriy narxdan yuqori bo'lishi kerak")
        if any(t >= price for t in targets):
            raise TradeError("SHORT: narx allaqachon target(lar)dan o'tgan yoki target narxdan yuqori")
        targets = sorted(targets, reverse=True)
    if abs(price - stop) / price * leverage >= LIQ_BUFFER:
        raise TradeError("stop likvidatsiya narxidan keyin turibdi: yelkani kamaytiring yoki stopni yaqinlashtiring")
    return targets


# ---------------------------------------------------------------- ochish
def open_trade(s, *, user: User | None, symbol: str, side: str, leverage: int, stop: float,
               targets: list[float], mode: str, size_pct: float | None = None, margin: float | None = None,
               bot: Bot | None = None, signal: Signal | None = None, price: float | None = None,
               risk_pct: float | None = None, manual: bool = False) -> Trade:
    symbol = symbol.upper().strip()
    if not symbol.endswith("USDT"):
        symbol += "USDT"
    try:
        price = price or public.mark_price(symbol)
    except ExchangeError as e:
        raise TradeError(f"{symbol} narxini olib bo'lmadi: {e}") from None
    targets = validate(side, price, stop, targets, leverage)
    split = default_split(len(targets))
    tg = [[t, w] for t, w in zip(targets, split)]
    common = dict(user_id=user.id if user else None, bot_id=bot.id if bot else None,
                  signal_id=signal.id if signal else None, symbol=symbol, side=side, leverage=leverage,
                  stop=stop, targets=tg, last_price=price,
                  breakeven_after_tp1=bot.breakeven_after_tp1 if bot else True)

    if mode == "reference":
        m = 100.0
        t = Trade(mode="reference", entry_price=price, qty=m * leverage / price, qty_open=m * leverage / price,
                  margin=m, **common)
        s.add(t)
        return t

    if mode == "paper":
        if user is None:
            raise TradeError("foydalanuvchi yo'q")
        m = margin if margin is not None else (risk_margin(user.paper_balance, risk_pct, price, stop, leverage) if risk_pct
                                               else user.paper_balance * (size_pct or 5) / 100)
        if m <= 0 or m > user.paper_balance:
            raise TradeError(f"virtual balans yetarli emas (bor: {user.paper_balance:.2f} USDT)")
        qty = m * leverage / price
        fee = qty * price * FEE
        user.paper_balance -= m + fee
        t = Trade(mode="paper", entry_price=price, qty=qty, qty_open=qty, margin=m, fees=fee, **common)
        s.add(t)
        return t

    if mode == "live":
        return _open_live(s, user, bot, common, size_pct, margin, price, risk_pct, manual)
    raise TradeError("noma'lum rejim")


def _client_for(key: ApiKey) -> Binance:
    x = Binance(decrypt(key.key_enc), decrypt(key.secret_enc), testnet=key.testnet)
    x.sync_time()
    return x


def risk_margin(balance: float, risk_pct: float, price: float, stop: float, leverage: int) -> float:
    """Stopda balansning risk_pct foizi yo'qoladigan marja (ko'pi bilan balansning 25% i)."""
    frac = abs(price - stop) / price
    if frac <= 0 or leverage <= 0:
        return 0.0
    return min(balance * risk_pct / 100 / (frac * leverage), balance * 0.25)


def _flatten(x, symbol: str, close_side: str, qty: Decimal, tries: int = 3) -> bool:
    """Stopsiz qolgan pozitsiyani yopish: avval reduce-only yopish, buyurtmalarni bekor qilish — keyin (xatosi to'siq emas)."""
    done = False
    for i in range(tries):
        try:
            x.market(symbol, close_side, qty, reduce_only=True)
            done = True
            break
        except ExchangeError as e:
            log.warning("yopish urinishi %s/%s: %s %s", i + 1, tries, symbol, e.code)
            if i + 1 < tries:
                time.sleep(0.5 * (i + 1))
    try:
        x.cancel_all(symbol)
    except ExchangeError:
        pass
    return done


UNKNOWN = ("NET", -1006, -1007, 500, 502, 503, 504)      # javob yo'q: buyurtma bajarilgan bo'lishi ham mumkin


def _enter(x, symbol: str, side: str, qty: Decimal, price: float) -> tuple[Decimal, float]:
    """Bozor buyrug'i. Javob kelmasa taxmin qilinmaydi: pozitsiya birjadan o'qiladi. Birja umuman o'qilmasa buyurtma
    bajarilgan deb hisoblanadi — shunda keyingi qadam stop qo'yadi va savdo kuzatuvdan tushib qolmaydi."""
    try:
        res = x.market(symbol, side, qty)
        return qty, float(res.get("avgPrice") or price) or price
    except ExchangeError as e:
        if e.code not in UNKNOWN:
            raise
        log.warning("ochish javobi kelmadi: %s %s", symbol, e.code)
    seen = False
    for _ in range(3):
        time.sleep(1)
        try:
            pos = next((p for p in x.positions() if p["symbol"] == symbol), None)
        except ExchangeError:
            continue
        seen = True
        if pos:
            return abs(d(pos["positionAmt"])), float(pos.get("entryPrice") or price) or price
    if seen:
        raise TradeError("Binance javob bermadi, pozitsiya ko'rinmayapti. Qayta ochishdan oldin Binance'da tekshiring")
    return qty, price


def _drop_exits(x, t: Trade) -> None:
    """Pozitsiya yopildi: undan qolgan stop va TP buyurtmalari keyingi savdoga tegmasin."""
    try:
        for o in x.open_orders(t.symbol):
            if o["side"] == guard.close_side(t.side) and o["type"] in guard.STOPS + guard.TAKES:
                x.cancel_order(t.symbol, o["id"], o["algo"])
    except ExchangeError as e:
        log.warning("qolgan TP/SL olinmadi %s: %s", t.symbol, e.code)


def _open_live(s, user, bot, common, size_pct, margin, price, risk_pct=None, manual=False) -> Trade:
    """manual — foydalanuvchi ilovada o'zi ochdi (PIN bilan): summa uning tanlovi, avto-savdo pauzasi to'siq emas.
    Kunlik zarar va umumiy hajm limitlari, stop majburiyligi ikkalasida ham bir xil."""
    if not live_enabled():
        raise TradeError("real savdo serverda o'chirilgan (LIVE_TRADING_ENABLED=0)")
    key = s.get(ApiKey, bot.api_key_id) if bot and bot.api_key_id else None
    if key is None and user is not None:
        key = s.scalars(select(ApiKey).where(ApiKey.user_id == user.id).order_by(ApiKey.id.desc())).first()
    if key is None:
        raise TradeError("live rejim uchun Binance API kaliti ulanmagan")
    why = compliance.refusal(s, key.user_id)          # mamlakat va shartlar: kalit egasi bo'yicha
    if why:
        raise TradeError(why)
    symbol, side, lev = common["symbol"], common["side"], common["leverage"]
    t = Trade(mode="live", entry_price=price, qty=0, qty_open=0, margin=0, status="error", **common)
    s.add(t)
    try:
        x = _client_for(key)
        rules = x.rules(symbol)
        if rules is None:
            raise TradeError(f"{symbol} Binance Futures'da yo'q")
        if x.hedge_mode():
            raise TradeError("Binance'da Hedge Mode yoqilgan — One-way Mode'ga o'tkazing")
        held = x.positions()
        if any(p["symbol"] == symbol for p in held):
            raise TradeError(f"{symbol} bo'yicha pozitsiya allaqachon ochiq")
        acct = x.summary()
        bal, upnl = acct["available"], sum(float(p.get("unRealizedProfit") or 0) for p in held)   # cross va isolated birga
        cs = bot.copy_set if bot else None
        if cs:
            lost = daily_loss(s, bot)
            base = bal + sum(o.margin for o in s.scalars(select(Trade).where(Trade.bot_id == bot.id, Trade.status == "open")))
            if base > 0 and lost < 0 and -lost / (base - lost) * 100 >= cs["dailyLossPct"]:
                raise TradeError(f"kunlik zarar limiti ({cs['dailyLossPct']:g}%)")
            if margin is not None and not manual and margin > bal * copyset.MAX_PCT / 100:
                raise TradeError(f"summa bo'sh balansning {copyset.MAX_PCT}% idan katta ({bal:.2f} USDT)")
            sig = s.get(Signal, common["signal_id"]) if common["signal_id"] else None
            late = copyset.late_reason(cs, sig, price) if sig and not manual else ""      # shu foydalanuvchi navbati kelgandagi yangi narx
            if late:
                raise TradeError(late)
        limit = cs["dailyLossPct"] if cs else (bot.max_daily_loss_pct if bot else 0)
        if limit and guard.day_loss_pct(guard.day_net(x), acct["wallet"], upnl) >= limit:   # Binance yozuvlari + ochiq zarar
            raise TradeError(f"kunlik zarar limiti ({limit:g}%)")
        m = margin if margin is not None else (risk_margin(bal, risk_pct, price, common["stop"], lev) if risk_pct
                                               else bal * (size_pct or 5) / 100)
        cap, equity = (cs or {}).get("maxExposure", 0), acct["wallet"] + upnl
        if cap:
            gross = sum(abs(float(p["positionAmt"])) * float(p["markPrice"]) for p in held) + m * lev
            if equity <= 0 or gross / equity > cap:
                raise TradeError(f"umumiy hajm limiti (hisobning {cap:g} barobari)")
        if m <= 0 or m > bal:
            raise TradeError(f"Binance balansi yetarli emas ({bal:.2f} USDT)")
        qty = floor_step(d(m * lev / price), rules.step)
        if qty < rules.min_qty or qty * d(price) < rules.min_notional:
            raise TradeError(f"hajm juda kichik: {qty}")
        x.set_margin_type(symbol, cs["margin"] if cs else "ISOLATED")
        x.set_leverage(symbol, lev)
        if used_weight() > WEIGHT_CAP * 0.75:   # stop va yopish buyruqlari uchun zaxira qoladi
            raise TradeError("Binance so'rov limiti yaqin, xavfsizlik uchun savdo ochilmadi")
        if bot and not manual and not s.scalar(select(Bot.active).where(Bot.id == bot.id)):    # tarqatish paytida to'xtatilgan bo'lishi mumkin
            raise TradeError("avto-savdo to'xtatildi")
        open_side, close_side = ("BUY", "SELL") if side == "LONG" else ("SELL", "BUY")
        qty, fill = _enter(x, symbol, open_side, qty, price)
        try:
            x.conditional(symbol, close_side, "STOP_MARKET", round_tick(d(common["stop"]), rules.tick), close_position=True)
        except ExchangeError as e:  # stopsiz pozitsiya qoldirilmaydi
            if _flatten(x, symbol, close_side, qty):
                raise TradeError(f"stop qo'yilmadi, pozitsiya darhol yopildi: {e}") from None
            # yopib ham bo'lmadi: savdo «ochiq» deb yoziladi — limitlarga kiradi va kuzatuvdan tushib qolmaydi
            t.entry_price, t.qty, t.qty_open, t.margin = fill, float(qty), float(qty), float(qty) * fill / lev
            t.fees, t.status = float(qty) * fill * FEE, "open"
            t.note = f"{NO_STOP}: stop qo'yilmadi va pozitsiyani yopib bo'lmadi, Binance'da qo'lda yoping ({e})"
            log.error("stopsiz pozitsiya: %s, foydalanuvchi %s", symbol, common["user_id"])
            return t
        parts = split_targets(qty, len(common["targets"]), [w for _, w in common["targets"]], rules, fill)
        tp_errors = []
        for (tp, _), part in zip(common["targets"], parts):
            if part > 0:
                try:
                    x.conditional(symbol, close_side, "TAKE_PROFIT_MARKET", round_tick(d(tp), rules.tick), qty=part)
                except ExchangeError as e:
                    tp_errors.append(str(e))
        t.entry_price, t.qty, t.qty_open, t.margin = fill, float(qty), float(qty), float(qty) * fill / lev
        t.fees = float(qty) * fill * FEE
        t.status = "open"
        t.note = ("TP xatolari: " + "; ".join(tp_errors)) if tp_errors else ""
    except (TradeError, ExchangeError, SizeError, ValueError) as e:
        t.note = str(e)
    return t


def close_signal(s, sig: Signal, note: str = "signal muallifi yopdi") -> list[str]:
    """Signalning barcha ochiq savdolarini bozor narxida yopadi va signalni yopilgan deb belgilaydi. Xatolar ro'yxati."""
    errors = []
    for t in s.scalars(select(Trade).where(Trade.signal_id == sig.id, Trade.status == "open", Trade.mode != "reference")):
        try:
            close_trade(s, t, note=note)
        except (ExchangeError, ValueError, TradeError) as e:
            errors.append(str(e))
    ref = s.scalar(select(Trade).where(Trade.signal_id == sig.id, Trade.mode == "reference", Trade.status == "open"))
    if ref:
        try:
            close_trade(s, ref, note=note)
        except (ExchangeError, ValueError, TradeError) as e:
            errors.append(str(e))
    ref = ref or s.scalar(select(Trade).where(Trade.signal_id == sig.id, Trade.mode == "reference"))
    if ref:
        _sync_signal(s, ref)
    if sig.closed is None:
        sig.closed = now()
    return errors


# ---------------------------------------------------------------- signal tarqatish
def broadcast_signal(s, sig: Signal, risk_pct: float | None = None, cap_leverage: bool = False,
                     size_pct: float | None = None) -> dict:
    """Signalni barcha faol botlarga yuboradi. Natija: {'opened': n, 'skipped': [...]}"""
    out = {"opened": 0, "skipped": []}

    def skip(bot, why: str, kind: str = "skip") -> None:
        out["skipped"].append(f"{bot.user.email}/{bot.name}: {why}")
        journal.add(s, bot.user_id, kind, journal.explain(why), sig.symbol)
    try:
        price = public.mark_price(sig.symbol)
    except ExchangeError as e:
        raise TradeError(f"narx olinmadi: {e}") from None
    open_trade(s, user=None, symbol=sig.symbol, side=sig.side, leverage=sig.leverage, stop=sig.stop,
               targets=list(sig.targets), mode="reference", signal=sig, price=price)
    from .billing import is_premium
    for bot in s.scalars(select(Bot).where(Bot.active.is_(True))):
        if sig.premium and not is_premium(s, bot.user):
            skip(bot, "Premium signal — obuna yo'q")
            continue
        if bot.mode == "live" and not is_premium(s, bot.user):   # avto-savdo (Binance'da real pozitsiya) — faqat Premium
            skip(bot, "avto-savdo faqat Premium obunada")
            continue
        if bot.mode == "paper" and not paper_enabled():
            skip(bot, "virtual savdo o'chirilgan")
            continue
        cs = bot.copy_set
        reason = bot_block_reason(s, bot) or copyset.skip_reason(cs, sig, price)
        if reason:
            skip(bot, reason)
            continue
        lev = min(bot.leverage, MAX_LEVERAGE, sig.leverage) if (risk_pct or cap_leverage or cs) else min(bot.leverage, MAX_LEVERAGE)
        if cs:   # foydalanuvchi o'zi sozlagan: hajm faqat uning tanlovi bo'yicha
            size = {"margin": cs["fixedUsdt"]} if cs["mode"] == "fixed" else {"size_pct": cs["sizePct"]}
        else:
            size = {"size_pct": size_pct or bot.size_pct, "risk_pct": risk_pct}
        try:
            t = open_trade(s, user=bot.user, bot=bot, signal=sig, symbol=sig.symbol, side=sig.side, leverage=lev,
                           stop=sig.stop, targets=list(sig.targets), mode=bot.mode,
                           price=price if bot.mode == "paper" else None, **size)
            s.flush()                          # standart qiymatlar (holat, izoh) shu yerda to'ladi
            if t.status == "open":
                out["opened"] += 1
                if t.note.startswith(NO_STOP):
                    skip(bot, t.note, "error")
                else:
                    journal.add(s, bot.user_id, "open", ("Virtual savdo: " if t.mode == "paper" else "") + f"{t.side} {t.leverage}x ochildi, kirish {t.entry_price:.8g}, "
                                f"marja {t.margin:.2f} USDT, stop {t.stop:.8g}" + (f". {t.note}" if t.note else ""), t.symbol)
            else:   # limit va qoidalar — oddiy o'tkazib yuborish; birja xatosi — xato
                skip(bot, t.note, "error" if "Binance xato" in t.note or "stop qo'yilmadi" in t.note else "skip")
        except TradeError as e:
            skip(bot, str(e))
    return out


def daily_loss(s, bot: Bot) -> float:
    """Bugun (UTC) yopilgan savdolar natijasi, komissiya bilan (manfiy — zarar)."""
    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return s.scalar(select(func.coalesce(func.sum(Trade.realized_pnl - Trade.fees), 0.0))
                    .where(Trade.bot_id == bot.id, Trade.closed >= start)) or 0.0


def bot_block_reason(s, bot: Bot) -> str:
    n_open = s.scalar(select(func.count()).select_from(Trade).where(Trade.bot_id == bot.id, Trade.status == "open"))
    if n_open >= bot.max_positions:
        return f"ochiq pozitsiyalar limiti ({bot.max_positions})"
    lost = daily_loss(s, bot)
    base = bot.user.paper_balance if bot.mode == "paper" else 0
    if base and lost < 0 and -lost / base * 100 >= bot.max_daily_loss_pct:
        return f"kunlik zarar limiti ({bot.max_daily_loss_pct}%)"
    return ""


# ---------------------------------------------------------------- yopish va kuzatish
ON_CLOSED: list = []   # wallet.py: umumiy hisob savdosi yopilganda natijani balanslarga taqsimlaydi


def _close_part(s, t: Trade, qty: float, price: float) -> None:
    sign = 1 if t.side == "LONG" else -1
    qty = min(qty, t.qty_open)
    pnl = (price - t.entry_price) * qty * sign
    fee = qty * price * FEE if t.mode != "reference" else 0.0
    t.realized_pnl += pnl
    t.fees += fee
    t.qty_open -= qty
    if t.mode == "paper" and t.user_id:
        u = s.get(User, t.user_id)
        u.paper_balance += t.margin * qty / t.qty + pnl - fee
    if t.qty_open <= t.qty * 1e-9:
        t.qty_open = 0.0
        t.status = "closed"
        t.closed = now()
        for fn in ON_CLOSED:
            try:
                fn(s, t)
            except Exception:  # noqa: BLE001 — hisob-kitob xatosi savdoni to'xtatmasin
                log.exception("on_closed hook")


def close_trade(s, t: Trade, price: float | None = None, note: str = "qo'lda yopildi") -> None:
    if t.status != "open":
        return
    if t.mode == "live":
        key = s.get(ApiKey, s.get(Bot, t.bot_id).api_key_id) if t.bot_id else None
        if key is None:
            key = s.scalars(select(ApiKey).where(ApiKey.user_id == t.user_id)).first()
        x = _client_for(key)
        pos = [p for p in x.positions() if p["symbol"] == t.symbol]
        if pos:                                 # avval yopiladi, keyin buyurtmalar olinadi: yopish o'tmasa stop joyida qoladi
            amt = abs(d(pos[0]["positionAmt"]))
            x.market(t.symbol, "SELL" if t.side == "LONG" else "BUY", amt, reduce_only=True)
            if any(p["symbol"] == t.symbol for p in x.positions()):     # qisman bajarildi: stop joyida, savdo kuzatuvda qoladi
                raise TradeError(f"{t.symbol} to'liq yopilmadi, qolgan qismi ochiq")
        try:
            x.cancel_all(t.symbol)
        except ExchangeError as e:
            log.warning("buyurtmalar bekor qilinmadi: %s %s", t.symbol, e.code)
    price = price or public.mark_price(t.symbol)
    _close_part(s, t, t.qty_open, price)
    t.note = (t.note + "; " if t.note else "") + note
    t.last_price = price
    if t.mode == "live":
        journal.add(s, t.user_id, "close", f"yopildi: {note}. Natija taxminan {t.pnl:+.2f} USDT", t.symbol)


_be_retry: dict[int, float] = {}


def _fill(x, t: Trade, qty: float) -> float | None:
    """Birja yozuvidagi haqiqiy yopilish narxi; o'qilmasa — None (chaqiruvchi hozirgi narxni taxmin deb oladi)."""
    try:
        made = t.created.replace(tzinfo=t.created.tzinfo or timezone.utc)
        return x.fill_price(t.symbol, guard.close_side(t.side), qty, int(made.timestamp() * 1000))
    except (ExchangeError, KeyError, ValueError) as e:
        log.warning("yopilish narxi o'qilmadi %s: %s", t.symbol, getattr(e, "code", type(e).__name__))
        return None


def manage_live(s, t: Trade, x, pos: dict) -> None:
    """Ochiq live savdo: birja TP bilan qisman yopganini yozadi va TP1'dan keyin stopni kirish narxiga ko'chiradi."""
    amt = abs(float(pos["positionAmt"]))
    if amt < t.qty_open * (1 - 1e-6):
        price, up = _fill(x, t, t.qty_open - amt), t.side == "LONG"
        hits = t.tp_hit                        # TP deb faqat haqiqiy bajarilgan narx targetga yetgan bo'lsa yoziladi
        while price and hits < len(t.targets) and (price >= t.targets[hits][0] * .999 if up else price <= t.targets[hits][0] * 1.001):
            hits += 1
        by_tp = hits > t.tp_hit
        _close_part(s, t, t.qty_open - amt, price or t.last_price)
        if by_tp:
            t.tp_hit, t.note = hits, f"TP{hits}"
        journal.add(s, t.user_id, "tp" if by_tp else "close", f"TP{hits} olindi, qolgan qism ochiq" if by_tp else "qisman yopildi", t.symbol)
    if not (t.tp_hit and t.breakeven_after_tp1) or t.status != "open" or t.stop == t.entry_price:
        return
    long = t.side == "LONG"
    if (t.stop > t.entry_price) if long else (t.stop < t.entry_price):      # stop allaqachon foydada
        return
    if (t.last_price <= t.entry_price) if long else (t.last_price >= t.entry_price):
        return                                                              # narx kirishdan o'tib ketgan: eski stop himoya qiladi
    if time.time() < _be_retry.get(t.id, 0):
        return
    try:
        orders = x.open_orders(t.symbol)
        now_stop, _ = guard.levels(orders, t.side)
        if now_stop and (now_stop >= t.entry_price if long else now_stop <= t.entry_price):     # birjada stop allaqachon yaxshiroq
            t.stop = now_stop
            return
        guard.replace_stop(x, t.symbol, t.side, abs(d(pos["positionAmt"])), t.entry_price, orders)
    except ExchangeError as e:
        if t.id not in _be_retry:
            journal.add(s, t.user_id, "error", f"stop kirish narxiga ko'chirilmadi: {journal.explain(e)}", t.symbol)
        _be_retry[t.id] = time.time() + 60
        return
    _be_retry.pop(t.id, None)
    t.stop = t.entry_price
    journal.add(s, t.user_id, "tp", "stop kirish narxiga ko'chirildi", t.symbol)


def apply_price(s, t: Trade, price: float) -> None:
    """Bitta narx bo'yicha stop / likvidatsiya / targetlarni tekshiradi (paper va reference uchun)."""
    t.last_price = price
    long = t.side == "LONG"
    remaining_margin = t.margin * t.qty_open / t.qty if t.qty else 0
    if t.unrealized <= -remaining_margin * LIQ_BUFFER:
        _close_part(s, t, t.qty_open, price)
        t.note = "likvidatsiya"
        return
    if (long and price <= t.stop) or (not long and price >= t.stop):
        _close_part(s, t, t.qty_open, t.stop)
        t.note = "stop (zararsiz)" if t.tp_hit and t.breakeven_after_tp1 else "stop"
        return
    while t.status == "open" and t.tp_hit < len(t.targets):
        tp, weight = t.targets[t.tp_hit]
        if (long and price >= tp) or (not long and price <= tp):
            last = t.tp_hit == len(t.targets) - 1
            _close_part(s, t, t.qty_open if last else t.qty * weight / 100, tp)
            t.tp_hit += 1
            t.note = f"TP{t.tp_hit}"
            if t.tp_hit == 1 and t.breakeven_after_tp1:
                t.stop = t.entry_price
        else:
            break


def _sync_signal(s, t: Trade) -> None:
    sig = s.get(Signal, t.signal_id)
    if sig is None:
        return
    sig.result_pct = round(t.pnl_pct, 2)
    if t.tp_hit:
        sig.status = f"tp{t.tp_hit}"          # kamida bitta target olingan (qolgani zararsiz stopda yopilgan bo'lishi mumkin)
    elif t.status == "closed":
        sig.status = "stopped" if ("stop" in t.note or "likvid" in t.note) else "closed"
    if t.status == "closed":
        sig.closed = t.closed


def tick() -> None:
    with Session() as s:
        trades = list(s.scalars(select(Trade).where(Trade.status == "open")))
        if not trades:
            return
        try:
            prices = public.all_mark_prices()
        except ExchangeError as e:
            log.warning("narxlar olinmadi: %s", e)
            return
        live_by_key: dict[int, list[Trade]] = {}
        for t in trades:
            p = prices.get(t.symbol)
            if p is None:
                continue
            if t.mode == "live":
                t.last_price = p
                kid = s.get(Bot, t.bot_id).api_key_id if t.bot_id else None
                if kid:
                    live_by_key.setdefault(kid, []).append(t)
                continue
            apply_price(s, t, p)
            if t.mode == "reference":
                _sync_signal(s, t)
        for kid, group in live_by_key.items():  # Binance'da yopilgan pozitsiyalarni belgilash
            try:
                x = _client_for(s.get(ApiKey, kid))
                held = {p["symbol"]: p for p in x.positions()}
            except (ExchangeError, ValueError) as e:
                log.warning("live pozitsiyalar olinmadi: %s", e)
                continue
            for t in group:
                if t.symbol not in held:
                    real = _fill(x, t, t.qty_open)
                    _close_part(s, t, t.qty_open, real or t.last_price)
                    t.note = (t.note + "; " if t.note else "") + "Binance'da yopildi" + ("" if real else " (natija taxminiy)")
                    _drop_exits(x, t)
                    journal.add(s, t.user_id, "close", f"Binance'da yopildi, natija taxminan {t.pnl:+.2f} USDT", t.symbol)
                    continue
                try:
                    manage_live(s, t, x, held[t.symbol])
                except (ExchangeError, ValueError, KeyError) as e:
                    log.warning("live savdo kuzatuvi %s: %s", t.symbol, getattr(e, "code", type(e).__name__))
        s.commit()


def _loop(stop: threading.Event) -> None:
    while not stop.is_set():
        monitor.beat("engine")
        try:
            tick()
        except Exception:  # dvigatel to'xtab qolmasin
            log.exception("engine tick xato")
        try:
            from . import virtual
            virtual.tick()
        except Exception:  # virtual hisob xatosi haqiqiy savdo kuzatuvini to'xtatmasin
            log.exception("virtual tick xato")
        stop.wait(TICK_SECONDS)


def start_engine() -> threading.Event:
    stop = threading.Event()
    threading.Thread(target=_loop, args=(stop,), daemon=True, name="engine").start()
    return stop
