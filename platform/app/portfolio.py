"""Portfel (faqat o'qish): Binance daromad tarixi → realized PnL (kun/hafta/oy/90 kun), hisob tarixi, risk ekspozitsiyasi.

Birjaga buyurtma yubormaydi. Hamma raqam foydalanuvchining o'z Binance hisobidan olinadi:
- realized PnL, komissiya va funding — /fapi/v1/income (Binance so'nggi ~3 oyni beradi);
- hamyon tarixi — hozirgi hamyon balansidan keyingi daromad va o'tkazmalarni ayirib tiklanadi (income'da hammasi bor);
- equity (ochiq PnL bilan) — ilova har soat saqlagan haqiqiy o'lchovlar (EquitySnap).
"""
from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError

from .binance import ExchangeError
from .db import ApiKey, EquitySnap, Session

log = logging.getLogger("apex.portfolio")

DAYS = 90
PAGE = 1000
MAX_PAGES = 6                 # bitta yangilashda ko'pi bilan 6 000 yozuv (har so'rov weight 30)
KEEP_DAYS = 400
SNAP_SECONDS = 3600
TZ = timezone(timedelta(hours=float(os.environ.get("AUTOSIG_TZ_HOURS", "5"))))   # Toshkent
TRADING = {"REALIZED_PNL": "pnl", "COMMISSION": "fees", "FUNDING_FEE": "funding"}
STABLE = ("USDT", "", "USDC", "BNFCR", "FDUSD", "USD1", "BUSD")      # 1 ≈ 1 USDT: natijaga qo'shiladi
WALLET = ("USDT", "")                                                # hamyon tarixi faqat USDT balansidan tiklanadi


class Limiter:
    """Server IP'sining Binance limiti savdo bilan umumiy: tarix o'qish daqiqasiga PER_MIN sahifadan oshmaydi,
    Binance «juda ko'p so'rov» desa butunlay to'xtab turadi."""
    PER_MIN, PAUSE = 24, 180                    # 24 × 30 = 720 weight/daqiqa
    CODES = (429, 418, -1003)

    def __init__(self) -> None:
        self._lock, self._hits, self._until = threading.Lock(), [], 0.0

    def take(self) -> None:
        t = time.time()
        with self._lock:
            self._hits = [h for h in self._hits if t - h < 60]
            if t < self._until or len(self._hits) >= self.PER_MIN:
                raise ExchangeError("BUSY", "so'rovlar ko'p, birozdan keyin yangilanadi")
            self._hits.append(t)

    def seen(self, e: ExchangeError) -> None:
        if e.code in self.CODES:
            with self._lock:
                self._until = time.time() + self.PAUSE

    def paused(self) -> bool:
        return time.time() < self._until


limiter = Limiter()


def fetch_income(x, now_ms: int, days: int = DAYS) -> tuple[list[dict], bool]:
    """So'nggi `days` kunlik daromad yozuvlari (eskidan yangiga) va ro'yxat to'liqmi."""
    start = now_ms - days * 86_400_000
    seen: dict[tuple, dict] = {}
    for _ in range(MAX_PAGES):
        limiter.take()
        rows = x.income(start, now_ms, PAGE)
        fresh = 0
        for r in rows:
            k = (r.get("tranId"), r.get("incomeType"), r.get("symbol"), r.get("asset"), r.get("time"), r.get("income"))
            if k not in seen:
                seen[k] = r
                fresh += 1
        if len(rows) < PAGE or not fresh:
            return sorted(seen.values(), key=lambda r: int(r["time"])), True
        start = max(int(r["time"]) for r in rows)
    return sorted(seen.values(), key=lambda r: int(r["time"])), False


def _day(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000, TZ).strftime("%Y-%m-%d")


def summarize(rows: list[dict], wallet: float, now_ms: int, days: int = DAYS, complete: bool = True) -> dict:
    """Kunlik natija, davrlar va hamyon tarixi. USDT va dollar steyblkoinlari; boshqa aktivdagi (BNB) komissiya alohida belgilanadi."""
    today = datetime.fromtimestamp(now_ms / 1000, TZ).date()
    names = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
    zero = {"pnl": 0.0, "fees": 0.0, "funding": 0.0, "n": 0}
    by = {n: dict(zero) for n in names}
    flow = dict.fromkeys(names, 0.0)          # hamyonni o'zgartirgan hamma narsa (o'tkazma ham)
    other_fees = False
    for r in rows:
        if r.get("asset", "USDT") not in STABLE:
            other_fees = other_fees or r.get("incomeType") == "COMMISSION"
            continue
        day, v = _day(int(r["time"])), float(r["income"])
        if day not in by:
            continue
        if r.get("asset", "USDT") in WALLET:
            flow[day] += v
        kind = TRADING.get(r.get("incomeType", ""))
        if kind:
            by[day][kind] += v
            by[day]["n"] += kind == "pnl"

    def net(d: dict) -> float:
        return d["pnl"] + d["fees"] + d["funding"]

    def period(n: int) -> dict:
        part = [by[k] for k in names[-n:]]
        green = sum(1 for d in part if net(d) > 0.005)
        red = sum(1 for d in part if net(d) < -0.005)
        return {"net": round(sum(map(net, part)), 2), "pnl": round(sum(d["pnl"] for d in part), 2),
                "fees": round(sum(d["fees"] for d in part), 2), "funding": round(sum(d["funding"] for d in part), 2),
                "fills": sum(d["n"] for d in part), "green": green, "red": red}

    curve, after = [], 0.0
    if complete:                               # to'liq bo'lmagan ro'yxatdan hamyon tarixini tiklab bo'lmaydi
        for name in reversed(names):           # kun oxiridagi hamyon = hozirgi − undan keyingi hamma harakat
            curve.append({"d": name, "v": round(wallet - after, 2)})
            after += flow[name]
        curve.reverse()
    return {"periods": {"day": period(1), "week": period(7), "month": period(30), "all": period(days)},
            "days": [{"d": n, "net": round(net(by[n]), 2), "n": by[n]["n"]} for n in names],
            "wallet": curve, "complete": complete, "otherFees": other_fees}


def closes(rows: list[dict], gap_ms: int = 60_000) -> list[dict]:
    """Yopilishlar: bir juftlikning bir daqiqa ichidagi PnL yozuvlari bitta yopilish (birja buyurtmani bo'lib bajaradi)."""
    out: list[dict] = []
    last: dict[str, dict] = {}
    for r in rows:
        if r.get("incomeType") != "REALIZED_PNL" or r.get("asset", "USDT") not in STABLE:
            continue
        sym, t, v = r.get("symbol", ""), int(r["time"]), float(r["income"])
        c = last.get(sym)
        if c and t - c["t"] <= gap_ms:
            c["pnl"] += v
            c["t"] = t
        else:
            c = last[sym] = {"s": sym, "t": t, "pnl": v}
            out.append(c)
    return [{**c, "pnl": round(c["pnl"], 2)} for c in out]


def analytics(rows: list[dict], now_ms: int, days: int = DAYS) -> dict:
    """Yopilgan savdolar tahlili. Komissiya va funding kirmaydi — Binance ularni alohida yozuvda beradi."""
    cs = closes([r for r in rows if int(r["time"]) >= now_ms - days * 86_400_000])
    win, loss = [c["pnl"] for c in cs if c["pnl"] > 0], [c["pnl"] for c in cs if c["pnl"] < 0]
    by: dict[str, dict] = {}
    for c in cs:
        b = by.setdefault(c["s"], {"s": c["s"], "pnl": 0.0, "n": 0, "w": 0})
        b["pnl"], b["n"], b["w"] = round(b["pnl"] + c["pnl"], 2), b["n"] + 1, b["w"] + (c["pnl"] > 0)
    run = peak = dd = 0.0                      # sof natija cho'qqisidan eng chuqur pasayish, USDT
    for r in rows:
        if r.get("asset", "USDT") in STABLE and r.get("incomeType") in TRADING:
            run += float(r["income"])
            peak = max(peak, run)
            dd = min(dd, run - peak)
    ranked = sorted(by.values(), key=lambda b: -b["pnl"])
    return {"n": len(cs), "w": len(win), "l": len(loss), "avgWin": round(sum(win) / len(win), 2) if win else None,
            "avgLoss": round(sum(loss) / len(loss), 2) if loss else None,
            "pf": round(sum(win) / -sum(loss), 2) if loss else None, "best": max(win, default=None), "worst": min(loss, default=None),
            "dd": round(dd, 2), "symbols": ranked if len(ranked) <= 8 else ranked[:4] + ranked[-4:], "last": cs[-60:][::-1]}


def exposure(positions: list[dict], equity: float) -> dict:
    """Ochiq pozitsiyalar hajmi va hisobga nisbati (haqiqiy yelka)."""
    long = sum(p["amt"] * p["mark"] for p in positions if p["side"] == "LONG")
    short = sum(p["amt"] * p["mark"] for p in positions if p["side"] == "SHORT")
    gross = long + short
    top = max(positions, key=lambda p: p["amt"] * p["mark"], default=None)
    return {"long": round(long, 2), "short": round(short, 2), "gross": round(gross, 2), "net": round(long - short, 2),
            "lev": round(gross / equity, 2) if equity > 0 else 0.0, "n": len(positions),
            "top": {"symbol": top["symbol"], "share": round(top["amt"] * top["mark"] / gross * 100)} if top and gross else None}


# ------------------------------------------------------------------ soatlik equity o'lchovi
def record(s, user_id: int, key_id: int, summary: dict, at: float | None = None) -> None:
    """Shu soatdagi equity: soatiga bitta qator (oxirgi o'lchov qoladi)."""
    hour = int((at or time.time()) // SNAP_SECONDS) * SNAP_SECONDS
    row = s.get(EquitySnap, (user_id, key_id, hour))
    if row is None:
        row = EquitySnap(user_id=user_id, key_id=key_id, hour=hour)
        s.add(row)
    row.wallet, row.equity = summary["wallet"], summary["wallet"] + summary["upnl"]


def history(s, user_id: int, key_id: int, days: int = DAYS) -> list[dict]:
    since = int(time.time()) - days * 86_400
    rows = s.scalars(select(EquitySnap).where(EquitySnap.user_id == user_id, EquitySnap.key_id == key_id,
                                              EquitySnap.hour >= since).order_by(EquitySnap.hour))
    return [{"t": r.hour * 1000, "v": round(r.equity, 2)} for r in rows]


def snapshot_all(client_for) -> int:
    """Ulangan hisoblarning equity'sini o'lchaydi (faqat o'qish). Xato bergan kalit o'tkazib yuboriladi."""
    done = 0
    with Session() as s:
        keys = list(s.scalars(select(ApiKey).order_by(ApiKey.testnet, ApiKey.id.desc())))
    seen: set[int] = set()
    for k in keys:
        if k.user_id in seen:                  # ilova ko'rsatadigan kalit (api_balance bilan bir xil tartib)
            continue
        seen.add(k.user_id)
        if limiter.paused():
            break
        try:
            sm = client_for(k).summary()
            with Session() as s:
                record(s, k.user_id, k.id, sm)
                s.commit()
            done += 1
        except (ExchangeError, ValueError, SQLAlchemyError) as e:
            if isinstance(e, ExchangeError):
                limiter.seen(e)
            log.info("equity o'lchanmadi (kalit %s): %s", k.id, getattr(e, "code", type(e).__name__))
        time.sleep(0.4)
    with Session() as s:
        s.execute(delete(EquitySnap).where(EquitySnap.hour < int(time.time()) - KEEP_DAYS * 86_400))
        s.commit()
    return done


def start(client_for) -> threading.Event | None:
    if os.environ.get("EQUITY_SNAPSHOTS", "1") != "1":
        return None
    stop = threading.Event()

    def loop() -> None:
        while not stop.wait(SNAP_SECONDS - time.time() % SNAP_SECONDS + 20):
            try:
                snapshot_all(client_for)
            except Exception:  # noqa: BLE001 — o'lchov xatosi ilovani to'xtatmasin
                log.exception("equity o'lchovi")

    threading.Thread(target=loop, daemon=True, name="equity").start()
    return stop
