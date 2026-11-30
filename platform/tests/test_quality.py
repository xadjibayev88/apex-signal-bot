from datetime import timedelta

from test_autosig import auto, env  # noqa: F401  (fixture'lar)


def test_daily_limit_and_gap(auto):  # noqa: F811
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    cfg = {**cfg, "daily_max": 1, "min_gap_min": 0}
    with main.Session() as s:
        assert len(service.scan(s, cfg, fetch)) == 1
        s.commit()
        assert service.quota_ok(s, cfg) is False          # kunlik limit to'ldi
        assert service.quota_ok(s, {**cfg, "daily_max": 4}) is True
        assert service.quota_ok(s, {**cfg, "daily_max": 4, "min_gap_min": 120}) is False  # oraliq hali o'tmagan
        sig = s.scalar(main.select(main.Signal))
        sig.created = service.now() - timedelta(hours=3)
        s.commit()
        assert service.quota_ok(s, {**cfg, "daily_max": 4, "min_gap_min": 120}) is True


def test_chart_api(auto):  # noqa: F811
    c, engine, main, fake, service, cfg, fetch, send, sent = auto
    rows = [[i * 3600_000, 100 + i * .1, 101 + i * .1, 99 + i * .1, 100.5 + i * .1, 10, i * 3600_000 + 1] for i in range(250)]
    engine.public.klines = lambda sym, tf, limit=300: rows
    d = c.get("/api/chart?symbol=btc&tf=1h").json()
    assert d["symbol"] == "BTCUSDT" and len(d["candles"]) == 250 and d["verdict"]
    assert c.get("/chart?symbol=BTCUSDT").status_code == 200
