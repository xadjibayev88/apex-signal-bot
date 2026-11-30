import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def test_purge_window(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/p.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from app import main
    main.init_db()
    now = datetime.now(timezone.utc)
    with main.Session() as s:
        s.add(main.Signal(symbol="BTCUSDT", side="LONG", entry=1, targets=[2], stop=0.5, note="x", created=now - timedelta(hours=1)))
        s.add(main.Signal(symbol="ETHUSDT", side="LONG", entry=1, targets=[2], stop=0.5, note="x", created=now - timedelta(days=2)))
        s.commit()
    monkeypatch.setenv("PURGE_SIGNALS_FROM", (now - timedelta(hours=5)).isoformat())
    monkeypatch.setenv("PURGE_SIGNALS_TO", (now + timedelta(hours=1)).isoformat())
    assert main.purge_signals_window() == 1
    with main.Session() as s:
        assert [g.symbol for g in s.scalars(main.select(main.Signal))] == ["ETHUSDT"]
