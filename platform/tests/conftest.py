"""Umumiy test muhiti: bot matnlari o'zbekcha manbada, so'rov limiti va real savdo roziligi faqat o'z testlarida yoqiladi."""
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))      # qaysi papkadan ishga tushirilsa ham «app» topiladi

os.environ.setdefault("BOT_DEFAULT_LANG", "uz")
os.environ.setdefault("LIVE_CONSENT_REQUIRED", "0")
os.environ.setdefault("ERROR_ALERTS", "0")
os.environ.setdefault("PRICE_HIKE_AT", "2099-01-01T00:00:00+05:00")      # asosiy narxlar sinovi sanaga bog'liq bo'lmasin


@pytest.fixture(autouse=True)
def _fresh_limits():
    from app import netguard
    netguard.reset()
    yield
