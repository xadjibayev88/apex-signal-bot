"""Tanga belgilari: SVG fayllar, server ro'yxati va ilova ro'yxati bir xil bo'lsin (aks holda 404 yoki harfli doira chiqadi)."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COINS = ROOT / "app" / "static" / "coins"


def _files() -> set[str]:
    return {f.stem for f in COINS.glob("*.svg")}


def test_server_ro_yxati_fayllar_bilan_bir_xil():
    assert set(json.loads((COINS / "index.json").read_text())) == _files()


def test_ilova_ro_yxati_fayllar_bilan_bir_xil():
    src = (ROOT / "web" / "src" / "state" / "coin-list.ts").read_text()
    names = re.search(r"new Set\(\(\s*'([^']+)'", src).group(1).split()
    assert set(names) == _files()


def test_svg_ichida_skript_yo_q():
    for f in COINS.glob("*.svg"):
        body = f.read_text().lower()
        assert "<script" not in body and "javascript:" not in body and "onload=" not in body, f.name
