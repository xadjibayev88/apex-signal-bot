"""Serverdagi o'zbekcha ovoz (egasi 2026-12-27): jonli AI limiti tugaganda ham suhbat ovozli davom etadi. Token sarflanmaydi.

Model — Gapiring Edge v2 (gapi.uz; kodi MIT, ovozi CC BY 4.0), doim erkak ovozi. Alohida Node jarayonida ishlaydi (uz-voice/serve.mjs):
yiqilsa ham savdo mexanizmi va sayt ishlayveradi, 3 daqiqa so'ralmasa o'chadi. O'chirish: UZ_VOICE=0.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import shutil
import subprocess
import threading
import time
from collections import OrderedDict
from pathlib import Path

log = logging.getLogger("apex.uzvoice")
ROOT = Path(__file__).resolve().parents[1] / "uz-voice"
MODEL = ROOT / "model"
IDLE, WAIT, QUEUE, RETRY, KEEP = 180, 12, 12, 60, 40
MAX_CHARS = 320

ONES = ["nol", "bir", "ikki", "uch", "to'rt", "besh", "olti", "yetti", "sakkiz", "to'qqiz"]
TENS = ["", "o'n", "yigirma", "o'ttiz", "qirq", "ellik", "oltmish", "yetmish", "sakson", "to'qson"]
COINS = {"BTC": "bitkoin", "ETH": "efir", "SOL": "solana", "TON": "tonkoin", "BNB": "bi en bi", "XRP": "iks ar pi", "DOGE": "dogikoin", "USDT": "yu es di ti", "AI": "ey ay"}


def number(n: int) -> str:
    if n < 10:
        return ONES[n]
    out = []
    for size, word in ((10**9, "milliard"), (10**6, "million"), (1000, "ming"), (100, "yuz")):
        k, n = divmod(n, size)
        if k:
            out.append(word if k == 1 and size <= 1000 else f"{number(k)} {word}")
    if n >= 10:
        out.append(TENS[n // 10])
    if n % 10:
        out.append(ONES[n % 10])
    return " ".join(out)


def _decimal(whole: str, frac: str) -> str:
    frac = frac.rstrip("0")[:8]
    if not frac:
        return number(int(whole))
    zeros = len(frac) - len(frac.lstrip("0"))
    return f"{number(int(whole))} butun {'nol ' * zeros}{number(int(frac))}"


def speakable(raw: object) -> str:
    """Ovoz modeli raqam va belgini o'qimaydi: hammasi so'zga aylantiriladi."""
    if not isinstance(raw, str):
        return ""
    t = re.sub(r"\{\{[^}]*\}\}|\[[^\]]*\]|https?://\S+", " ", raw)
    t = re.sub(r"[*_#`~<>|«»\"“”]", " ", t)
    t = re.sub(r"[ʻʼ‘’′`]", "'", t)
    t = re.sub(r"[\U0001F000-\U0001FAFF\u2190-\u2BFF\uFE0F\u200D]", " ", t)
    t = re.sub(r"(?<=\d)[ \u00a0\u202f,](?=\d{3}(?!\d))", "", t)                                  # 87 000 va 87,000
    t = re.sub(r"(?<![\d.])(\d{1,2}):(\d{2})(?!\d)", lambda m: number(int(m[1])) + (f" {number(int(m[2]))}" if int(m[2]) else ""), t)
    t = re.sub(r"\$\s?(\d+(?:[.,]\d+)?)(\s?(?:ming|million|milliard|trillion))?", lambda m: f"{m[1]}{m[2] or ''} dollar", t)
    t = re.sub(r"(?<![\w.])[-−](?=\d)", "minus ", t)
    t = re.sub(r"(\d)\s?%", r"\1 foiz", t).replace("%", " foiz")
    t = re.sub(r"(\d{1,3})[xх]\b", r"\1 karra", t)
    t = re.sub(r"\b[A-Z]{2,5}\b", lambda m: COINS.get(m[0], m[0]), t)
    t = re.sub(r"(\d{1,12})[.,](\d{1,12})(?!\d)", lambda m: _decimal(m[1], m[2]), t)
    t = re.sub(r"(\d{1,9})-(?=[^\W\d_])", lambda m: number(int(m[1])) + ("nchi " if number(int(m[1]))[-1] in "aeiou" else "inchi "), t)
    t = re.sub(r"(?<=\d)\s?[-–]\s?(?=\d)", " ", t)
    t = re.sub(r"\d+", lambda m: number(int(m[0])) if len(m[0]) < 13 else " ".join(ONES[int(x)] for x in m[0]), t)
    t = t.replace("&", " va ").replace("+", " plyus ").replace("=", " teng ")
    t = re.sub(r"\s*/\s*", " yoki ", t)
    t = re.sub(r"\s+([,.!?])", r"\1", t)
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\b(foiz|dollar) (ga|dan|da|ni|ning|lik)\b", r"\1\2", t)
    if len(t) > MAX_CHARS:
        t = t[:MAX_CHARS].rsplit(" ", 1)[0]
    return t if re.search(r"[^\W\d_]", t) else ""


class Voice:
    def __init__(self, cmd: list[str], available: bool, idle: float = IDLE):
        self.cmd, self.available, self.idle = cmd, available, idle
        self.lock = threading.Lock()
        self.proc: subprocess.Popen | None = None
        self.jobs: dict[int, dict] = {}
        self.kept: OrderedDict[str, bytes] = OrderedDict()
        self.seq, self.used, self.blocked = 0, 0.0, 0.0

    def _start(self) -> subprocess.Popen | None:       # self.lock ichida
        if self.proc and self.proc.poll() is None:
            return self.proc
        if not self.available or time.time() < self.blocked:
            return None
        try:
            # Jarayonga faqat kerakli o'zgaruvchilar beriladi: kalit va tokenlar unga ko'rinmaydi.
            p = subprocess.Popen(self.cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1,
                                 env={"PATH": os.environ.get("PATH", ""), "UZ_VOICE_DIR": str(MODEL)})
        except OSError as e:
            log.warning("o'zbekcha ovoz ochilmadi: %s", type(e).__name__)
            self.blocked = time.time() + RETRY
            return None
        self.proc, self.used = p, time.time()
        threading.Thread(target=self._read, args=(p,), daemon=True, name="uzvoice-read").start()
        threading.Thread(target=self._rest, args=(p,), daemon=True, name="uzvoice-idle").start()
        return p

    def _read(self, p: subprocess.Popen) -> None:
        for line in p.stdout or ():
            try:
                m = json.loads(line)
            except ValueError:
                continue
            job = self.jobs.get(m.get("id") or 0)
            if job:
                job["wav"] = base64.b64decode(m["wav"]) if m.get("wav") else None
                job["done"].set()
        with self.lock:
            if self.proc is p:
                self.proc = None
                if not getattr(p, "asked", False):
                    self.blocked = time.time() + RETRY
                    log.warning("o'zbekcha ovoz jarayoni to'xtadi")
                for job in list(self.jobs.values()):
                    job["done"].set()

    def _rest(self, p: subprocess.Popen) -> None:
        while p.poll() is None:
            time.sleep(min(5, self.idle))
            with self.lock:
                if self.jobs or time.time() - self.used < self.idle:
                    continue
                p.asked = True  # type: ignore[attr-defined]
            p.terminate()
            return

    def warm(self) -> None:
        with self.lock:
            if self._start():
                self.used = time.time()

    def speak(self, text: str, manner: str = "warm") -> bytes | None:
        """WAV (24 kHz) yoki None: ovoz yo'q, navbat uzun yoki kechikdi. Bloklaydi, alohida oqimda chaqiriladi."""
        with self.lock:
            if text in self.kept:
                self.kept.move_to_end(text)
                return self.kept[text]
            p = self._start() if len(self.jobs) < QUEUE else None
            if not p:
                return None
            self.seq += 1
            n, self.used = self.seq, time.time()
            job = self.jobs[n] = {"done": threading.Event(), "wav": None}
            try:
                p.stdin.write(json.dumps({"id": n, "text": text, "manner": manner}) + "\n")  # type: ignore[union-attr]
                p.stdin.flush()  # type: ignore[union-attr]
            except (OSError, ValueError):
                self.jobs.pop(n, None)
                return None
        job["done"].wait(WAIT)
        with self.lock:
            self.jobs.pop(n, None)
            self.used = time.time()
            if job["wav"]:
                self.kept[text] = job["wav"]
                while len(self.kept) > KEEP:
                    self.kept.popitem(last=False)
        return job["wav"]

    def stop(self) -> None:
        with self.lock:
            p, self.proc = self.proc, None
        if p:
            p.asked = True  # type: ignore[attr-defined]
            p.terminate()


_node = shutil.which("node")
voice = Voice([_node or "node", str(ROOT / "serve.mjs")], bool(_node) and (MODEL / "bundle.json").exists() and os.environ.get("UZ_VOICE") != "0")
