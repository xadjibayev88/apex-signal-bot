"""Ilova tekshiruvida (2026-12-22) topilgan xatolar qaytmasin."""
from app import applock, coins_market


def test_scene_art_is_served_while_locked():
    assert applock._is_open("/3d/dial-light.avif") and applock._is_open("/sfx/ui/correct.wav")
    assert not applock._is_open("/api/balance") and not applock._is_open("/api/virtual")


def test_icon_of_a_1000x_contract_is_looked_up_by_the_real_coin(monkeypatch):
    asked = []
    monkeypatch.setattr(coins_market, "icon_url", lambda sym: asked.append(sym))
    for sym in ("1000PEPE", "1000000mog", "1inch", "btc"):
        assert coins_market.api_icon(sym).status_code == 404
    assert asked == ["pepe", "mog", "1inch", "btc"]
