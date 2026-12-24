"""Binance USDT-M Futures REST mijozi. Faqat standart kutubxona (Termux'da pandas/python-binance shart emas).

Kalitlar hech qachon logga yozilmaydi: xatolarda faqat Binance kodi va xabari qaytadi.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal

from .sizing import SymbolRules, d

LIVE_URL = "https://fapi.binance.com"
TEST_URL = "https://testnet.binancefuture.com"
SPOT_URL = "https://api.binance.com"
WEIGHT_CAP = 2400               # Binance: bitta IP uchun daqiqasiga
_weight = {"used": 0, "at": 0.0}


def used_weight() -> int:
    """Shu daqiqada server IP'si ishlatgan Binance limiti (javob sarlavhasidan)."""
    return _weight["used"] if int(time.time() // 60) == int(_weight["at"] // 60) else 0


class ExchangeError(RuntimeError):
    def __init__(self, code, msg):
        super().__init__(f"Binance xato {code}: {msg}")
        self.code = code


def writes_allowed() -> bool:
    """Demo rejim qulfi: TRADING_MODE=demo bo'lsa haqiqiy birjaga hech qanday buyurtma, bekor qilish yoki sozlama so'rovi ketmaydi —
    LIVE_TRADING_ENABLED yoki MANUAL_ORDERS_ENABLED adashib yoqilgan bo'lsa ham. Testnet va o'qish so'rovlari ochiq."""
    return os.environ.get("TRADING_MODE", "").strip().lower() != "demo"


class Binance:
    def __init__(self, key: str = "", secret: str = "", testnet: bool = False, timeout: int = 15):
        self._key, self._secret = key, secret.encode()
        self.base = TEST_URL if testnet else LIVE_URL
        self.timeout = timeout
        self._rules: dict[str, SymbolRules] = {}
        self._offset = 0

    # ---- past daraja
    def _request(self, method: str, path: str, params: dict | None = None, signed: bool = False, base: str | None = None):
        if method != "GET" and (base or self.base) != TEST_URL and not writes_allowed():
            raise ExchangeError("DEMO", "virtual rejim: real buyurtma yuborilmadi")
        params = {k: v for k, v in (params or {}).items() if v is not None}
        if signed:
            params["timestamp"] = int(time.time() * 1000) + self._offset
            params["recvWindow"] = 5000
            q = urllib.parse.urlencode(params)
            q += "&signature=" + hmac.new(self._secret, q.encode(), hashlib.sha256).hexdigest()
        else:
            q = urllib.parse.urlencode(params)
        req = urllib.request.Request(f"{base or self.base}{path}?{q}", method=method)
        if self._key:
            req.add_header("X-MBX-APIKEY", self._key)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                if (base or self.base) == LIVE_URL and (r.headers.get("X-MBX-USED-WEIGHT-1M") or "").isdigit():
                    _weight.update(used=int(r.headers["X-MBX-USED-WEIGHT-1M"]), at=time.time())
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            try:
                body = json.loads(e.read().decode())
                raise ExchangeError(body.get("code", e.code), body.get("msg", "")) from None
            except (ValueError, AttributeError):
                raise ExchangeError(e.code, "HTTP xato") from None
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise ExchangeError("NET", type(e).__name__) from None

    def sync_time(self) -> None:
        self._offset = int(self._request("GET", "/fapi/v1/time")["serverTime"]) - int(time.time() * 1000)

    # ---- ochiq ma'lumot
    def rules(self, symbol: str) -> SymbolRules | None:
        if not self._rules:
            for s in self._request("GET", "/fapi/v1/exchangeInfo")["symbols"]:
                if s.get("status") != "TRADING" or s.get("contractType") != "PERPETUAL":
                    continue
                f = {x["filterType"]: x for x in s["filters"]}
                self._rules[s["symbol"]] = SymbolRules(
                    tick=d(f["PRICE_FILTER"]["tickSize"]), step=d(f["LOT_SIZE"]["stepSize"]),
                    min_qty=d(f["LOT_SIZE"]["minQty"]), min_notional=d(f.get("MIN_NOTIONAL", {}).get("notional", "5")))
        return self._rules.get(symbol)

    def all_mark_prices(self) -> dict[str, float]:
        return {p["symbol"]: float(p["markPrice"]) for p in self._request("GET", "/fapi/v1/premiumIndex")}

    def tickers_24h(self) -> list[dict]:
        return self._request("GET", "/fapi/v1/ticker/24hr")

    def restrictions(self) -> dict:
        """Kalit ruxsatlari (Binance Spot API): o'qish, futures, pul yechish, IP cheklovi, muddat."""
        return self._request("GET", "/sapi/v1/account/apiRestrictions", signed=True, base=SPOT_URL)

    def premium_index(self) -> list[dict]:
        return self._request("GET", "/fapi/v1/premiumIndex")

    def futures_info(self, symbol: str) -> dict:
        """Ochiq futures ma'lumoti: funding, ochiq pozitsiyalar hajmi (OI) va akkauntlarning long/short nisbati."""
        p = self._request("GET", "/fapi/v1/premiumIndex", {"symbol": symbol})
        oi = self._request("GET", "/fapi/v1/openInterest", {"symbol": symbol})
        ls = self._request("GET", "/futures/data/globalLongShortAccountRatio", {"symbol": symbol, "period": "1h", "limit": 1})
        mark = float(p["markPrice"])
        return {"mark": mark, "funding": float(p.get("lastFundingRate") or 0) * 100, "nextFunding": int(p.get("nextFundingTime") or 0),
                "oiUsd": float(oi["openInterest"]) * mark, "longPct": round(float(ls[-1]["longAccount"]) * 100, 1) if ls else None}

    def mark_price(self, symbol: str) -> float:
        return float(self._request("GET", "/fapi/v1/premiumIndex", {"symbol": symbol})["markPrice"])

    # ---- hisob
    def balance(self) -> float:
        for a in self._request("GET", "/fapi/v2/balance", signed=True):
            if a["asset"] == "USDT":
                return float(a["availableBalance"])
        return 0.0

    def summary(self) -> dict:
        """Futures hisobi: USDT balans, bo'sh mablag', ochiq pozitsiyalar foydasi/zarari."""
        out = {"wallet": 0.0, "available": 0.0, "upnl": 0.0, "other": {}}
        for a in self._request("GET", "/fapi/v2/balance", signed=True):
            if a["asset"] == "USDT":
                out.update(wallet=float(a["balance"]), available=float(a["availableBalance"]),
                           upnl=float(a.get("crossUnPnl", 0) or 0))
            elif float(a.get("balance") or 0) > 0:      # faqat ko'rsatish uchun: savdo hajmi USDT'dan hisoblanadi
                out["other"][a["asset"]] = float(a["balance"])
        return out

    def income(self, start: int, end: int, limit: int = 1000) -> list[dict]:
        """Daromad tarixi (realized PnL, komissiya, funding, o'tkazmalar): faqat o'qish."""
        return self._request("GET", "/fapi/v1/income", {"startTime": start, "endTime": end, "limit": limit}, signed=True)

    def hedge_mode(self) -> bool:
        return bool(self._request("GET", "/fapi/v1/positionSide/dual", signed=True)["dualSidePosition"])

    def positions(self) -> list[dict]:
        return [p for p in self._request("GET", "/fapi/v2/positionRisk", signed=True) if float(p["positionAmt"]) != 0]

    def set_leverage(self, symbol: str, leverage: int) -> None:
        self._request("POST", "/fapi/v1/leverage", {"symbol": symbol, "leverage": leverage}, signed=True)

    def set_margin_type(self, symbol: str, margin_type: str) -> None:
        try:
            self._request("POST", "/fapi/v1/marginType", {"symbol": symbol, "marginType": margin_type}, signed=True)
        except ExchangeError as e:
            if e.code != -4046:  # "No need to change margin type"
                raise

    # ---- buyurtmalar
    def market(self, symbol: str, side: str, qty: Decimal, reduce_only: bool = False) -> dict:
        return self._request("POST", "/fapi/v1/order", {
            "symbol": symbol, "side": side, "type": "MARKET", "quantity": format(qty, "f"),
            "reduceOnly": "true" if reduce_only else None, "newOrderRespType": "RESULT"}, signed=True)

    def conditional(self, symbol: str, side: str, kind: str, trigger: Decimal,
                    qty: Decimal | None = None, close_position: bool = False) -> dict:
        """STOP_MARKET / TAKE_PROFIT_MARKET. Avval yangi Algo Order API, ishlamasa eski endpoint."""
        common = {"symbol": symbol, "side": side, "type": kind, "workingType": "MARK_PRICE",
                  "closePosition": "true" if close_position else None,
                  "quantity": None if close_position else format(qty, "f"),
                  "reduceOnly": None if close_position else "true"}
        try:
            return self._request("POST", "/fapi/v1/algoOrder",
                                 {**common, "algoType": "CONDITIONAL", "triggerPrice": format(trigger, "f")}, signed=True)
        except ExchangeError as algo_err:
            if algo_err.code == "NET":
                raise
            try:
                return self._request("POST", "/fapi/v1/order", {**common, "stopPrice": format(trigger, "f")}, signed=True)
            except ExchangeError as legacy_err:
                raise ExchangeError(legacy_err.code, f"{legacy_err} (algo: {algo_err})") from None

    def cancel_all(self, symbol: str) -> None:
        errors = []
        for method, path in (("DELETE", "/fapi/v1/allOpenOrders"), ("DELETE", "/fapi/v1/algoOpenOrders")):
            try:
                self._request(method, path, {"symbol": symbol}, signed=True)
            except ExchangeError as e:
                errors.append(e)
        if len(errors) == 2:
            raise errors[0]

    def open_order_symbols(self) -> set[str]:
        return {o["symbol"] for o in self._request("GET", "/fapi/v1/openOrders", signed=True)}

    def open_orders(self, symbol: str) -> list[dict]:
        """Juftlikning ochiq buyurtmalari — oddiy va shartli (algo) ro'yxatlar birga. Ikkalasidan biri o'qilmasa xato:
        chala ro'yxat bilan «stop yo'q» deb xulosa qilinmaydi."""
        out = [{"id": o["orderId"], "algo": False, "type": o.get("origType") or o.get("type", ""), "side": o.get("side", ""),
                "trigger": float(o.get("stopPrice") or 0), "price": float(o.get("price") or 0), "qty": float(o.get("origQty") or 0),
                "all": str(o.get("closePosition")).lower() == "true"}
               for o in self._request("GET", "/fapi/v1/openOrders", {"symbol": symbol}, signed=True)]
        out += [{"id": o["algoId"], "algo": True, "type": o.get("orderType", ""), "side": o.get("side", ""),
                 "trigger": float(o.get("triggerPrice") or 0), "price": float(o.get("price") or 0), "qty": float(o.get("quantity") or 0),
                 "all": str(o.get("closePosition")).lower() == "true"}
                for o in self._request("GET", "/fapi/v1/openAlgoOrders", {"symbol": symbol}, signed=True)]
        return out

    def fill_price(self, symbol: str, side: str, qty: float, since_ms: int) -> float | None:
        """Oxirgi `qty` miqdor haqiqatda qaysi o'rtacha narxda bajarilgan (birja yozuvi); yetarli yozuv bo'lmasa — None."""
        start = max(since_ms, int(time.time() * 1000) - 6 * 86_400_000)
        rows = self._request("GET", "/fapi/v1/userTrades", {"symbol": symbol, "startTime": start, "limit": 1000}, signed=True)
        need, cost = qty, 0.0
        for r in sorted((r for r in rows if r["side"] == side), key=lambda r: -int(r["time"])):
            part = min(need, float(r["qty"]))
            cost, need = cost + part * float(r["price"]), need - part
            if need <= qty * 1e-6:
                return cost / qty
        return None

    def cancel_order(self, symbol: str, order_id: int, algo: bool) -> None:
        if algo:
            self._request("DELETE", "/fapi/v1/algoOrder", {"algoId": order_id}, signed=True)
        else:
            self._request("DELETE", "/fapi/v1/order", {"symbol": symbol, "orderId": order_id}, signed=True)
