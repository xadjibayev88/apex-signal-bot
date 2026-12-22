"""«Apex» maskotining aqli: /api/assistant/ask (Gemini chaqiruvi soxtalashtiriladi)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main  # avval main: assistant uni import qiladi
    from app import assistant  # isort: skip
    with TestClient(main.app) as cl:
        yield cl, assistant


def test_no_key_returns_503(c):
    cl, _ = c
    r = cl.post("/api/assistant/ask", json={"message": "Stop-loss nima?"})
    assert r.status_code == 503 and r.json()["code"] == "no_key"


def test_empty_message(c):
    cl, _ = c
    assert cl.post("/api/assistant/ask", json={"message": "  "}).status_code == 400


def test_answer_with_history_and_limit(c, monkeypatch):
    cl, a = c
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    seen = {}

    def fake(key, body):
        seen["body"] = body
        return "Stop-loss — zararni cheklovchi buyruq. {{go:calc}}"

    monkeypatch.setattr(a, "_call", fake)
    monkeypatch.setattr(a, "LIMIT_GUEST", 2)
    hist = [{"role": "user", "text": "Ismim Ali"}, {"role": "model", "text": "Salom, Ali!"}]
    r = cl.post("/api/assistant/ask", json={"message": "Stop-loss nima?", "history": hist})
    assert r.status_code == 200 and "{{go:calc}}" in r.json()["text"]
    contents = seen["body"]["contents"]
    assert contents[0] == {"role": "user", "parts": [{"text": "Ismim Ali"}]}
    assert contents[-1]["role"] == "user" and contents[-1]["parts"][0]["text"] == "Stop-loss nima?"
    assert "Apex" in seen["body"]["systemInstruction"]["parts"][0]["text"]
    assert cl.post("/api/assistant/ask", json={"message": "yana"}).status_code == 200
    assert cl.post("/api/assistant/ask", json={"message": "yana"}).status_code == 429
