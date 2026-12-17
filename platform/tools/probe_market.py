"""Bozor manbalarini tekshirish: qaysi biri shu serverdan ishlaydi. python platform/tools/probe_market.py"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import market as mk  # noqa: E402
from app.binance import ExchangeError  # noqa: E402

for name, cls in mk.ALL.items():
    p = cls()
    t0 = time.time()
    try:
        tk = p.tickers()
        btc = next((t for t in tk if t["symbol"] == "BTCUSDT"), None)
        k = p.klines("BTCUSDT", "15m", 300)
        print(f"OK   {name:16} tickers={len(tk)} btc={btc and float(btc['lastPrice'])} chg={btc and float(btc['priceChangePercent']):.2f}"
              f" vol={btc and float(btc['quoteVolume']):.3g} klines={len(k)} last={k[-1][:7]} {time.time() - t0:.1f}s")
    except (ExchangeError, KeyError, IndexError, TypeError, ValueError) as e:
        print(f"FAIL {name:16} {type(e).__name__}: {e}")
try:
    caps = mk.top_by_market_cap(500)
    print("caps", len(caps), caps[:12])
except (ExchangeError, KeyError, TypeError) as e:
    print("caps FAIL", e)
    caps = []
try:
    fb = mk.binance_futures_bases()
    print("binance futures tangalari", len(fb), sorted(fb)[:10])
except (ExchangeError, KeyError, TypeError) as e:
    print("binance futures ro'yxati FAIL", e)
m = mk.PublicMarket()
u = mk.Universe(m)
syms = u.get()
print("universe", len(syms), u.source, m.source, syms[:20])

# signal skaneri (faqat hisob, hech narsa e'lon qilinmaydi)
from app.autosig.service import config  # noqa: E402
from app.autosig.strategy import Candle, find_signal  # noqa: E402

cfg = config()
ideas, done = [], 0
for sym in syms:
    try:
        rows = m.klines(sym, cfg["timeframe"], 300)[:-1]
        done += 1
    except ExchangeError:
        continue
    for back in range(0, 24):   # oxirgi 24 soatdagi (1h) har bir sham uchun: signal chiqarmidi?
        cs = [Candle(int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), int(r[6])) for r in rows[:len(rows) - back]]
        idea = find_signal(sym, cs, cfg)
        if idea:
            ideas.append((sym, idea.side, back))
print(f"skaner ({cfg['timeframe']}): {done}/{len(syms)} juftlik o'qildi, oxirgi 24 soatda {len(ideas)} ta signal bo'lardi: {ideas[:15]}")
