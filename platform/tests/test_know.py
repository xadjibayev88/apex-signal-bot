"""Apex AI biladigan bozor (app/know.py): narx tarixi, umumiy bozor, yangiliklar. Birja va saytlar soxtalashtiriladi."""
import calendar
import re
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
MIN, HOUR, DAY = 60_000, 3_600_000, 86_400_000
STEP = {"1m": MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY}
at = lambda *a: calendar.timegm((*a, *(0,) * (6 - len(a)))) * 1000  # noqa: E731
NOW = at(2026, 12, 26, 17, 0)
BORN = at(2024, 1, 1)


def price(t: int) -> float:
    """Soxta bozor: 2024-yil 1-yanvarda 100, har kuni 1 dollarga o'sadi; 2026-yil 1-iyunda eng yuqori nuqta."""
    return 100 + (t - BORN) / DAY


def klines(q: dict) -> list:
    step, n, a = STEP[q["interval"]], int(q["limit"]), int(q.get("startTime") or 0)
    first = max(BORN, -(-a // step) * step) if a else max(BORN, (NOW // step - n + 1) * step)
    out = []
    for t in range(first, min(first + n * step, NOW), step):
        o, c = price(t), price(min(t + step, NOW))
        peak = 5000.0 if t <= at(2026, 6, 1, 12) < t + step else max(o, c)
        out.append([t, str(o), str(peak), str(min(o, c)), str(c), "1", 0])
    return out


COINS = [{"id": i, "symbol": s, "name": n, "image": f"https://x/{s}.png", "market_cap_rank": k, "current_price": p, "market_cap": cap, "total_volume": 1.0,
          "price_change_percentage_24h_in_currency": d, "price_change_percentage_7d_in_currency": w, "price_change_percentage_30d_in_currency": m, "price_change_percentage_1y_in_currency": y,
          "sparkline_in_7d": {"price": []}} for k, (i, s, n, p, cap, d, w, m, y) in enumerate([
              ("bitcoin", "btc", "Bitcoin", 1190.0, 800.0, 1.0, 2.0, 100.0, 50.0), ("tether", "usdt", "Tether", 1.0, 100.0, 0.0, 0.0, 0.0, 0.0),
              ("solana", "sol", "Solana", 60.0, 100.0, -2.0, -4.0, -50.0, 10.0), ("dogecoin", "doge", "Dogecoin", 0.1, 50.0, 3.0, 9.0, 0.0, None)], 1)]
RSS = """<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[Bitcoin falls below $50,000 &amp; recovers]]></title><link>https://example.com/a</link><pubDate>Sat, 26 Dec 2026 12:00:00 +0000</pubDate><description><![CDATA[<p>Traders &mdash; <b>calm</b></p>]]></description></item>
<item><title>Solana upgrade is live</title><link>https://example.com/b</link><pubDate>Fri, 25 Dec 2026 12:00:00 +0000</pubDate><description>Network news</description></item>
<item><title>Xato havola</title><link>http://example.com/c</link><pubDate>Fri, 25 Dec 2026 12:00:00 +0000</pubDate></item>
<item><title>Sanasiz</title><link>https://example.com/d</link></item></channel></rss>"""


@pytest.fixture()
def k(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/k.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    for m in [x for x in sys.modules if x == "app" or x.startswith("app.")]:
        del sys.modules[m]
    from app import main  # avval main: know uni import qiladi
    from app import know  # isort: skip
    calls = []

    def get(url, timeout=8.0):
        calls.append(url)
        if "/klines?" in url:
            q = dict(p.split("=") for p in url.split("?")[1].split("&"))
            if q["symbol"] == "BTCUSDT" or (q["symbol"] == "1000PEPEUSDT" and "fapi" in url):
                return klines(q)
            raise OSError("bunday juftlik yo'q")
        if "/coins/markets" in url:
            return COINS
        if url.endswith("/global"):
            return {"data": {"total_market_cap": {"usd": 3.05e12}, "market_cap_percentage": {"btc": 57.31}}}
        if "alternative.me" in url:
            return {"data": [{"value": str(20 + i % 60), "value_classification": "Fear"} for i in range(366)]}
        raise OSError("yopiq")

    know._cache.clear(), know._where.clear(), know.CM._cache.clear()
    monkeypatch.setattr(know.CM, "_get", get)
    monkeypatch.setattr(know.M, "all_prices", lambda: {"BTCUSDT": price(NOW)})
    monkeypatch.setattr(know, "_feed", lambda source, url, real=know._feed: know._parse(source, RSS) if source == "CoinDesk" else [])
    know.calls, know.app = calls, main.app
    return know


def test_a_month_ago_is_known(k):
    """Egasi: «1 oy oldingi ma'lumotlarni bilmayman deyapti» — davr boshi, eng yuqori va past nuqtasi, tarixi bilan."""
    r = k.coin("btc", "month", now=NOW / 1000)
    p, h = r["say"]["period"], r["say"]["history"]
    assert p["name"] == "last 30 days" and p["price_at_start_usd"] == pytest.approx(price(NOW) - 30, abs=0.3) and p["change_percent"] > 0
    assert p["lowest_at"] == "2026-11-26" and p["highest_at"] == "2026-12-26"
    assert h["1 year ago"]["price_usd"] == pytest.approx(price(NOW) - 365, abs=1) and h["30 days ago"]["price_usd"] == pytest.approx(price(NOW) - 30, abs=1)
    assert r["say"]["all_time_high_on_binance"]["date"] == "2026-06-01" and r["say"]["trading_since"] == "2024-01-01"
    assert r["say"]["rsi_14_days"] > 60 and r["say"]["average_50_days_usd"] < r["say"]["price_now_usd"]
    c = r["card"]
    assert c["name"] == "Bitcoin" and c["span"] == "month" and c["at"] is None and 40 <= len(c["line"]) <= 100 and c["line"][-1] == pytest.approx(price(NOW), abs=1)


def test_every_period_and_the_whole_history(k):
    for span, days in (("day", 1), ("week", 7), ("quarter", 91), ("half", 182), ("year", 365)):
        s = k.coin("BTC", span, now=NOW / 1000)["say"]["period"]["price_at_start_usd"]
        assert s == pytest.approx(price(NOW) - days, abs=1.6), span
    assert k.coin("BTC", "all", now=NOW / 1000)["say"]["period"]["price_at_start_usd"] == 100
    assert k.coin("BTC", "bir oy", now=NOW / 1000)["card"]["span"] == "day"          # noma'lum davr — bugun


def test_exact_date_and_hour_in_the_users_time(k):
    r = k.coin("BTC", date="2025-03-10", tz=300, now=NOW / 1000)                      # Toshkent kuni UTC'dan 5 soat oldin boshlanadi
    a = r["say"]["asked_date"]
    assert a["when"] == "2025-03-10" and a["opened_at_usd"] == pytest.approx(price(at(2025, 3, 9, 19)), abs=0.06) and a["closed_at_usd"] == pytest.approx(price(at(2025, 3, 10, 19)), abs=0.06)
    assert r["card"]["at"] == {"t": at(2025, 3, 9, 19), "unit": "day", "p": pytest.approx(price(at(2025, 3, 10, 19)))} and r["card"]["line"][0] < r["card"]["line"][-1]
    h = k.coin("BTC", date="2026-12-26", hour="09:00", tz=300, now=NOW / 1000)["say"]["asked_date"]
    assert h["when"] == "2026-12-26 09:00" and h["price_usd"] == pytest.approx(price(at(2026, 12, 26, 4)), abs=0.06)
    y = k.coin("BTC", date="2026", tz=0, now=NOW / 1000)["say"]["asked_date"]
    assert y["when"] == "2026" and y["highest_usd"] == 5000 and y["highest_on"] == "2026-06-01"
    m = k.coin("BTC", date="2025-02", tz=0, now=NOW / 1000)["say"]["asked_date"]
    assert m["closed_at_usd"] == pytest.approx(price(at(2025, 3, 1)), abs=0.06)


def test_impossible_questions_are_answered_honestly(k):
    assert "future" in k.coin("BTC", date="2027-01-01", now=NOW / 1000)["say"]["error"]
    old = k.coin("BTC", date="2015-05-05", now=NOW / 1000)["say"]
    assert "no price" in old["error"] and old["trading_since"] == "2024-01-01"
    for bad in ("kecha", "2026-13-01", "2026-02-30", "26.11.2026"):
        assert "date must look like" in k.coin("BTC", date=bad, now=NOW / 1000)["say"]["error"], bad
    assert "not found" in k.coin("YOQTANGA", now=NOW / 1000)["say"]["error"] and k.coin("")["say"]["error"]


def test_names_pairs_and_thousand_coins(k):
    assert [k.symbol(x) for x in ("btcusdt", "BTC/USDT", "$sol", "Solana", "dogecoin", "1000PEPE", "USDT", None)] == ["BTC", "BTC", "SOL", "SOL", "DOGE", "PEPE", "USDT", ""]
    r = k.coin("PEPE", now=NOW / 1000)["card"]
    assert r["line"][-1] == pytest.approx(price(NOW) / 1000, rel=0.01) or r["price"] == pytest.approx(price(NOW) / 1000, rel=0.01)


def test_answer_comes_from_memory_and_renews_behind(k, monkeypatch):
    k.coin("BTC", "week", now=NOW / 1000)
    n = len(k.calls)
    k.coin("BTC", "week", now=NOW / 1000)
    assert len(k.calls) == n                                                          # ikkinchi savol birjani bezovta qilmaydi
    slow = []
    monkeypatch.setattr(k.time, "time", lambda real=time.time: real() + 700)          # eskirgan, lekin hali yaroqli
    monkeypatch.setattr(k, "_klines", lambda *a: slow.append(a) or time.sleep(0.4) or [])
    t = time.perf_counter()
    assert k.daily("BTC")
    assert time.perf_counter() - t < 0.2                                              # kutmaydi, yangisi orqa fonda
    time.sleep(0.1)
    assert slow


def test_missing_coin_is_not_asked_again_and_again(k):
    k.coin("YOQTANGA", now=NOW / 1000)
    n = sum("YOQTANGA" in u for u in k.calls)
    k.coin("YOQTANGA", now=NOW / 1000)
    assert sum("YOQTANGA" in u for u in k.calls) == n


def test_whole_market_over_a_period(k):
    m = k.market("month")
    assert m["say"]["of_the_100_largest_coins"] == {"rose": 2, "fell": 1} and m["say"]["leaders"][0]["coin"] == "Bitcoin"      # stablkoin sanalmaydi
    assert m["say"]["market_cap_change_percent"] == pytest.approx((1050 / (400 + 100 + 200 + 50) - 1) * 100, abs=0.1)
    assert m["say"]["total_market_cap_billion_usd"] == 3050 and m["say"]["bitcoin_dominance_percent"] == 57.3 and set(m["say"]["fear_and_greed_index"]) == {"now", "7 days ago", "30 days ago", "1 year ago"}
    assert m["card"]["up"] == 2 and m["card"]["top"][0]["ch"] == 100.0 and m["card"]["mood"] == 20
    assert k.market("quarter")["card"]["span"] == "day"


def test_news_is_text_only(k):
    r = k.news()
    assert [n["title"] for n in r["say"]["headlines"]] == ["Bitcoin falls below $50,000 & recovers", "Solana upgrade is live"]
    assert r["card"]["list"][0]["url"] == "https://example.com/a" and "<" not in str(r["say"])
    assert [n["title"] for n in k.news("SOL")["say"]["headlines"]] == ["Solana upgrade is live"]
    assert "nothing fresh about DOGE" in k.news("DOGE")["say"]["note"]


def test_api_and_limits(k, monkeypatch):
    from fastapi.testclient import TestClient

    cl = TestClient(k.app)
    monkeypatch.setattr(k.time, "time", lambda: NOW / 1000)
    b = cl.get("/api/know/price", params={"coin": "BTC", "date": "2026-12-26", "at": "09:00", "tz": "300"}).json()
    assert b["say"]["asked_date"]["when"] == "2026-12-26 09:00" and b["card"]["sym"] == "BTC"
    assert cl.get("/api/know/market", params={"period": "week"}).json()["card"]["span"] == "week"
    assert cl.get("/api/know/nimadir").json()["say"]["error"] == "unknown tool"
    monkeypatch.setattr(k.time, "time", time.time)
    monkeypatch.setattr(k, "LIMIT", (1, 60))
    assert cl.get("/api/know/news").status_code == 429


def test_user_clock(k, monkeypatch):
    monkeypatch.setattr(k.time, "time", lambda: at(2026, 12, 26, 20) / 1000)
    assert "2026-12-27, yakshanba, soat 01:00" in k.clock(300) and "2026-12-26, shanba" in k.clock(0)
    assert [k.zone(x) for x in ("300", 180, None, "x", 9999)] == [300, 180, 300, 300, 300]
    for d in k.DECLS:                                                                  # Google faqat shu ko'rinishni qabul qiladi
        assert re.fullmatch(r"[a-z_]+", d["name"]) and d["parameters"]["type"] == "OBJECT"
