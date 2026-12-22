"""Himoya mantiqi: kunlik zarar (Binance daromad tarixi bo'yicha), stopni xavfsiz almashtirish va pozitsiya xavfi.

Hech narsa o'zicha ishga tushmaydi: dvigatel faqat LIVE_TRADING_ENABLED=1 da, qo'lda amallar faqat MANUAL_ORDERS_ENABLED=1 da chaqiradi.
"""
from __future__ import annotations

import time
from decimal import Decimal

from .binance import ExchangeError
from .sizing import d, round_tick

DAY_MS = 86_400_000
TRADING = ("REALIZED_PNL", "COMMISSION", "FUNDING_FEE")
STOPS = ("STOP_MARKET", "STOP")
TAKES = ("TAKE_PROFIT_MARKET", "TAKE_PROFIT")
NEAR = 0.35          # kirishdan likvidatsiyagacha yo'lning shundan kami qolsa — xavfli


def close_side(side: str) -> str:
    return "SELL" if side == "LONG" else "BUY"


def day_net(x, now_ms: int | None = None) -> float:
    """Bugungi (UTC) haqiqiy natija: yopilgan PnL + komissiya + funding, butun futures hisobi bo'yicha."""
    now_ms = now_ms or int(time.time() * 1000)
    start = now_ms - now_ms % DAY_MS
    total, seen = 0.0, set()
    while True:
        rows = x.income(start, now_ms, 1000)
        fresh = 0
        for r in rows:
            k = (r.get("tranId"), r.get("incomeType"), r.get("symbol"), r.get("asset"), r.get("time"), r.get("income"))
            if k in seen:
                continue
            seen.add(k)
            fresh += 1
            if r.get("incomeType") in TRADING and r.get("asset", "USDT") in ("USDT", ""):
                total += float(r["income"])
        if len(rows) < 1000:
            return total
        if not fresh or len(seen) >= 5000:     # hammasi o'qilmadi — taxmin bilan savdo ochilmaydi
            raise ExchangeError("BUSY", "bugungi yozuvlar juda ko'p")
        start = max(int(r["time"]) for r in rows)


def day_loss_pct(net: float, wallet: float, upnl: float) -> float:
    """Kun boshidagi balansga nisbatan zarar, %. Ochiq savdolarning zarari ham kiradi (foydasi zararni yopmaydi)."""
    loss = -(net + min(0.0, upnl))
    start = wallet - net
    if loss <= 0:
        return 0.0
    return loss / start * 100 if start > 0 else 100.0


def position(p: dict) -> dict:
    """Binance positionRisk qatori → ilova uchun pozitsiya (faqat birja bergan raqamlardan)."""
    amt, entry, mark = float(p["positionAmt"]), float(p["entryPrice"]), float(p["markPrice"])
    lev, liq = int(float(p.get("leverage") or 1)), float(p.get("liquidationPrice") or 0)
    pnl, cross = float(p.get("unRealizedProfit") or 0), str(p.get("marginType", "")).lower() == "cross"
    size = abs(amt) * mark
    margin = float(p.get("isolatedMargin") or 0) - pnl if not cross and float(p.get("isolatedMargin") or 0) else abs(amt) * entry / lev
    left = None                                 # 1 — kirish narxida, 0 — likvidatsiyada
    if liq > 0 and entry != liq:
        left = max(0.0, min(1.0, (mark - liq) / (entry - liq)))
    return {"symbol": p["symbol"], "side": "LONG" if amt > 0 else "SHORT", "amt": abs(amt), "entry": entry, "mark": mark,
            "pnl": round(pnl, 2), "roe": round(pnl / margin * 100, 1) if margin > 0 else None, "lev": lev, "size": round(size, 2),
            "margin": round(margin, 2), "cross": cross, "liq": liq or None, "liqPct": round(abs(mark - liq) / mark * 100, 2) if liq and mark else None,
            "left": None if left is None else round(left, 3), "near": left is not None and left < NEAR,
            "hedge": str(p.get("positionSide", "BOTH")) != "BOTH"}


def levels(orders: list[dict], side: str) -> tuple[float | None, list[float]]:
    """Pozitsiyani himoya qilayotgan stop (narxga eng yaqini) va Take Profit darajalari."""
    mine = [o for o in orders if o["side"] == close_side(side)]
    st = [o["trigger"] for o in mine if o["type"] in STOPS and o["trigger"]]
    tk = sorted((o["trigger"] for o in mine if o["type"] in TAKES and o["trigger"]), reverse=side == "SHORT")
    return ((max(st) if side == "LONG" else min(st)) if st else None), tk


def _ref(res) -> tuple[int, bool] | None:
    if isinstance(res, dict):
        if res.get("algoId"):
            return int(res["algoId"]), True
        if res.get("orderId"):
            return int(res["orderId"]), False
    return None


def replace_stop(x, symbol: str, side: str, qty: Decimal, price: float, orders: list[dict] | None = None) -> float:
    """Stopni almashtiradi. Pozitsiya bir lahza ham stopsiz qolmaydi: avval vaqtinchalik yangi stop, keyin eskisi olinadi,
    so'ng to'liq yopuvchi (closePosition) stop. Oxirgi qadam o'tmasa vaqtinchalik stop joyida qoladi."""
    rules = x.rules(symbol)
    if rules is None:
        raise ExchangeError("RULES", f"{symbol} Binance Futures'da yo'q")
    trig, cs = round_tick(d(price), rules.tick), close_side(side)
    old = [o for o in (x.open_orders(symbol) if orders is None else orders) if o["side"] == cs and o["type"] in STOPS]
    temp = _ref(x.conditional(symbol, cs, "STOP_MARKET", trig, qty=qty))
    for o in old:
        try:
            x.cancel_order(symbol, o["id"], o["algo"])
        except ExchangeError as e:              # eski stop joyida: yangisi ham turadi, ikkalasi ham himoya
            if e.code == -2011:                 # buyurtma allaqachon yo'q
                continue
            raise ExchangeError("OLDSTOP", "yangi stop qo'yildi, lekin eskisini olib bo'lmadi — Binance'da tekshiring") from None
    try:
        x.conditional(symbol, cs, "STOP_MARKET", trig, close_position=True)
    except ExchangeError:
        return float(trig)
    if temp:
        try:
            x.cancel_order(symbol, *temp)
        except ExchangeError:
            pass                                # bir narxda ikkita reduce-only stop — zararsiz
    return float(trig)
