"""Oddiy ovozli rejim, server ovozi matni va AI limiti ogohlantirishi. Google soxtalashtiriladi."""
import base64
import json
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
AUDIO = base64.b64encode(b"\x01\x02" * 16000).decode()


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    monkeypatch.setenv("UZ_VOICE", "0")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "MAXFIY-KALIT")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main
    from app import spare  # isort: skip
    monkeypatch.setattr(spare.A, "_market_context", lambda s: "")
    with TestClient(main.app) as cl:
        yield cl, spare


def test_voice_question_is_heard_and_answered_in_one_request(c, monkeypatch):
    cl, sp = c
    seen = {}
    monkeypatch.setattr(sp.K, "run", lambda n, a, tz: {"say": {"p": 1}, "card": {"sym": "BTC", "price": 87000}})

    def fake(key, body, run):
        seen.update(body=body, tool=run("price", {"coin": "BTC"}))
        return "SAVOL: Bitkoin narxi qancha?\nHozir sakson yetti ming dollar."
    monkeypatch.setattr(sp.A, "_call", fake)
    r = cl.post("/api/assistant/live/talk", json={"audio": AUDIO, "lang": "uz", "history": [{"role": "user", "text": "Salom"}]})
    assert r.json() == {"heard": "Bitkoin narxi qancha?", "text": "Hozir sakson yetti ming dollar.", "cards": [{"kind": "price", "sym": "BTC", "price": 87000}]}
    clip = seen["body"]["contents"][-1]["parts"][-1]["inlineData"]
    assert clip["mimeType"] == "audio/wav" and base64.b64decode(clip["data"])[:4] == b"RIFF"


def test_silence_bad_audio_and_hourly_limit(c, monkeypatch):
    cl, sp = c
    monkeypatch.setattr(sp.A, "_call", lambda *a: "SAVOL: -")
    monkeypatch.setattr(sp.A, "LIMIT_GUEST", 2)
    assert cl.post("/api/assistant/live/talk", json={"audio": "yo'q"}).status_code == 400
    assert cl.post("/api/assistant/live/talk", json={"audio": AUDIO}).json()["code"] == "quiet"
    cl.post("/api/assistant/live/talk", json={"audio": AUDIO})
    assert cl.post("/api/assistant/live/talk", json={"audio": AUDIO}).status_code == 429
    assert cl.post("/api/assistant/live/say", json={"text": "Salom"}).status_code == 503      # ovoz o'chirilgan


def test_numbers_become_words(c):
    from app.uzvoice import speakable as f
    assert f("BTC $87 432") == "bitkoin sakson yetti ming to'rt yuz o'ttiz ikki dollar"
    assert f("0.0582 dollar") == "nol butun nol besh yuz sakson ikki dollar"
    assert f("-4,5% ga tushdi") == "minus to'rt butun besh foizga tushdi"
    assert f("2025-yil 14:30") == "ikki ming yigirma beshinchi yil o'n to'rt o'ttiz"
    assert f("{{go:stats}} 🚀") == "" and len(f("so'z " * 200)) <= 320


def test_voice_process_answers_caches_and_survives_a_crash(tmp_path):
    from app.uzvoice import Voice
    fake = tmp_path / "v.py"
    fake.write_text("import sys,json,base64\nfor l in sys.stdin:\n m=json.loads(l)\n if m['text']=='yiqil': sys.exit(1)\n print(json.dumps({'id':m['id'],'wav':base64.b64encode(m['text'].encode()).decode()}),flush=True)\n")
    v = Voice([sys.executable, "-I", str(fake)], True)
    assert v.speak("salom") == b"salom" and v.speak("salom") == b"salom" and v.seq == 1
    t = time.time()
    assert v.speak("yiqil") is None and time.time() - t < 5
    assert v.speak("yana") is None                                    # bir daqiqa dam: qayta-qayta yiqilmaydi
    assert Voice(["yo'q"], False).speak("salom") is None


def test_owner_is_warned_before_and_when_the_limit_ends(c, monkeypatch):
    from app import limits as L
    sent, day = [], ["2026-12-27"]
    monkeypatch.setattr(L, "_send", sent.append)
    monkeypatch.setattr(L, "_today", lambda: day[0])
    refusal = json.dumps({"error": {"details": [{"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "10"}]}]}})
    for _ in range(9):
        L.count("m")
    assert not sent                                                   # limit soni hali noma'lum
    L.refused("m", refusal.replace("PerDay", "PerMinute"))
    assert not sent
    L.refused("m", refusal); L.refused("m", refusal)
    assert len(sent) == 1 and "tugadi" in sent[0]
    day[0] = "2026-12-28"
    for _ in range(9):
        L.count("m")
    assert len(sent) == 2 and "8 / 10" in sent[1]
    L.live_gone(); L.live_gone()
    assert len(sent) == 3


def test_key_trace_never_shows_the_key_or_project(monkeypatch):
    import io
    import urllib.error

    from app import limits as L

    def no(req, timeout=0):
        raise urllib.error.HTTPError(req.full_url, 403, "x", {}, io.BytesIO(b'{"error":{"details":[{"metadata":{"consumer":"projects/123456789012"}}]}}'))
    monkeypatch.setattr(L.urllib.request, "urlopen", no)
    t = L.trace("SIRLI-KALIT")
    assert "loyiha izi: " in t and "nomalum" not in t and "SIRLI" not in t and "123456789012" not in t


def test_answer_without_the_transcript_line_is_not_lost(c, monkeypatch):
    cl, sp = c
    monkeypatch.setattr(sp.A, "_call", lambda *a: "Bitkoin hozir sakson yetti ming dollar.")
    assert cl.post("/api/assistant/live/talk", json={"audio": AUDIO}).json() == {"heard": "", "text": "Bitkoin hozir sakson yetti ming dollar.", "cards": []}
