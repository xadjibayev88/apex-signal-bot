"""Umumiy test muhiti: bot matnlari o'zbekcha manbada, so'rov limiti va real savdo roziligi faqat o'z testlarida yoqiladi."""
import os

import pytest

os.environ.setdefault("BOT_DEFAULT_LANG", "uz")
os.environ.setdefault("LIVE_CONSENT_REQUIRED", "0")
os.environ.setdefault("ERROR_ALERTS", "0")


@pytest.fixture(autouse=True)
def _fresh_limits():
    from app import netguard
    netguard.reset()
    yield
