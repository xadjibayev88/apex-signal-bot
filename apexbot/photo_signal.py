"""Rasmli qisqa signal: «Открыла шорт: 20х 80$ / Стоп: 41.30» + birja skrinshoti (LTCUSDT, oxirgi narx).

Coin nomi va kirish narxi skrinshotdan bepul OCR (tesseract) bilan o'qiladi. Take Profit'lar egasi qoidasi bo'yicha
formula bilan qo'yiladi: stopgacha masofa (R) ning 1, 2, 3 barobari (settings: "tp_rr"). Bu tahlil emas — mexanik qoida.
Biror narsa aniq o'qilmasa yoki mantiqan xato bo'lsa signal kanalga chiqmaydi (egasiga tekshirish uchun yuboriladi).
"""
from __future__ import annotations

import asyncio
import re
import shutil

from .parser import Signal

OPEN_RE = re.compile(r"откры(?:л|ла|ли|ваю)?\s+(шорт|лонг|short|long)\b", re.I)
LEV_RE = re.compile(r"(\d{1,3})\s*[xх×]\b|\b[xх×]\s*(\d{1,3})\b", re.I)
STOP_RE = re.compile(r"Стоп\s*:?\s*(\d+(?:[.,]\d+)?)", re.I)
TICKER_RE = re.compile(r"\b([A-Z0-9]{2,15})[-/ ]?USDT\b")
NUM_LINE_RE = re.compile(r"^\s*\$?(\d{1,7}(?:[.,]\d{1,8})?)\s*$")
DEFAULT_TP_RR = (1.0, 2.0, 3.0)
MIN_STOP_PCT, MAX_STOP_PCT = 0.2, 30.0


class PhotoSignalError(ValueError):
    """Rasmli signal, lekin ishonchli o'qib bo'lmadi (kanalga chiqarilmaydi)."""


def parse_open_text(text: str) -> dict | None:
    """«Открыла шорт: 20х 80$ / Стоп: 41.30» -> {side, leverage, stop}; boshqa matn bo'lsa None."""
    m = OPEN_RE.search(text or "")
    if not m:
        return None
    side = "SHORT" if m.group(1).lower() in ("шорт", "short") else "LONG"
    stop = STOP_RE.search(text)
    if not stop:
        raise PhotoSignalError("stop yo'q")
    line = text[m.end():].splitlines()[0] if text[m.end():] else ""
    lev = LEV_RE.search(line) or LEV_RE.search(text)
    leverage = int(next(g for g in lev.groups() if g)) if lev else None
    return {"side": side, "leverage": leverage, "stop": float(stop.group(1).replace(",", "."))}


def parse_screenshot(ocr_text: str) -> tuple[str, float]:
    """OCR matnidan (ticker, oxirgi narx). Narx — ticker satridan keyingi birinchi «faqat raqam» satri."""
    lines = (ocr_text or "").splitlines()
    tick_i = next((i for i, ln in enumerate(lines) if TICKER_RE.search(ln)), None)
    if tick_i is None:
        raise PhotoSignalError("rasmda coin nomi (…USDT) topilmadi")
    ticker = TICKER_RE.search(lines[tick_i]).group(1)
    for ln in lines[tick_i + 1:]:
        m = NUM_LINE_RE.match(ln)
        if m:
            return ticker, float(m.group(1).replace(",", "."))
    raise PhotoSignalError("rasmda narx topilmadi")


def _round_like(x: float, ref: float) -> float:
    decimals = max(2, len(f"{ref:.10f}".rstrip("0").split(".")[1]) if "." in f"{ref:.10f}".rstrip("0") else 2)
    return round(x, decimals)


def build_signal(info: dict, ticker: str, entry: float, tp_rr=DEFAULT_TP_RR) -> Signal:
    side, stop = info["side"], info["stop"]
    if entry <= 0 or stop <= 0:
        raise PhotoSignalError("narxlar noto'g'ri")
    if side == "SHORT" and stop <= entry:
        raise PhotoSignalError("SHORT, lekin stop narxdan past")
    if side == "LONG" and stop >= entry:
        raise PhotoSignalError("LONG, lekin stop narxdan yuqori")
    risk = abs(stop - entry)
    pct = risk / entry * 100
    if not MIN_STOP_PCT <= pct <= MAX_STOP_PCT:
        raise PhotoSignalError(f"stop masofasi g'ayrioddiy ({pct:.2f}%) — rasm noto'g'ri o'qilgan bo'lishi mumkin")
    sign = -1 if side == "SHORT" else 1
    targets = tuple(_round_like(entry + sign * k * risk, entry) for k in tp_rr)
    if any(t <= 0 for t in targets):
        raise PhotoSignalError("take profit 0 dan past chiqdi")
    return Signal(symbol=ticker + "USDT", side=side, entry=entry, targets=targets, stop=stop)


async def ocr_image(data: bytes, timeout: float = 40) -> str:
    """Rasm baytlarini tesseract bilan matnga aylantiradi (Termux: pkg install tesseract)."""
    exe = shutil.which("tesseract")
    if not exe:
        raise PhotoSignalError("tesseract o'rnatilmagan (Termux: pkg install tesseract)")
    proc = await asyncio.create_subprocess_exec(exe, "stdin", "stdout", stdin=asyncio.subprocess.PIPE,
                                                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
    try:
        out, _ = await asyncio.wait_for(proc.communicate(data), timeout)
    except asyncio.TimeoutError:
        proc.kill()
        raise PhotoSignalError("rasm o'qish juda uzoq davom etdi") from None
    return out.decode("utf-8", "ignore")
