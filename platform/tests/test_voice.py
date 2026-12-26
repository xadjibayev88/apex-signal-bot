"""Ovozli Apex AI: /api/assistant/live (token, vaqt hisobi, vositalar). Google'ga ulanish soxtalashtiriladi."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
WEB = Path(__file__).resolve().parents[1] / "web" / "src" / "voice" / "tools.ts"


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("ENGINE_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "t")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "MAXFIY-KALIT")
    for m in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
        del sys.modules[m]
    from fastapi.testclient import TestClient

    from app import main
    from app import voice as live  # isort: skip
    monkeypatch.setattr(live, "mint", lambda key, s, v="v1alpha": f"auth_tokens/{int(s)}")
    monkeypatch.setattr(live.A, "_market_context", lambda s: "\n\nBOZOR: BTC 98910")
    with TestClient(main.app) as cl:
        yield cl, live


def test_guest_gets_token_but_never_the_key(c):
    cl, live = c
    r = cl.post("/api/assistant/live", json={"lang": "uz", "history": [{"role": "user", "text": "Ismim Ali"}, {"role": "bot", "text": "Salom, Ali"}, "xato"]})
    b = r.json()
    assert r.status_code == 200 and b["token"].startswith("auth_tokens/")
    assert "MAXFIY-KALIT" not in r.text
    assert b["url"].startswith("wss://generativelanguage.googleapis.com/") and b["seconds"] == int(live.MINUTES_GUEST * 60)
    s, text = b["setup"], b["setup"]["systemInstruction"]["parts"][0]["text"]
    assert "Ismim Ali" in text and "BTC 98910" in text and "KIRMAGAN" in text
    assert s["generationConfig"]["speechConfig"]["languageCode"] == "uz"
    assert s["realtimeInputConfig"]["automaticActivityDetection"]["disabled"] is True   # gap boshi va oxirini tugma aytadi


def test_time_is_charged_only_while_connected(c, monkeypatch):
    cl, live = c
    t = [1000.0]
    monkeypatch.setattr(live.quota, "now", lambda: t[0])
    a = cl.post("/api/assistant/live", json={}).json()
    t[0] += 30
    cl.post("/api/assistant/live/end", json={"session": a["session"]})
    t[0] += 600                                                    # uzilgan vaqt hisobga kirmaydi
    b = cl.post("/api/assistant/live", json={}).json()
    assert b["seconds"] == int(live.MINUTES_GUEST * 60) - 30
    cl.post("/api/assistant/live/end", json={"session": a["session"]})   # eski xabar yangi ulanishni yopmaydi
    t[0] += 170                                                    # ilova tugaganini aytmadi: berilgan vaqt sarflandi
    r = cl.post("/api/assistant/live", json={})
    assert r.status_code == 429 and r.json()["code"] == "limit" and r.json()["minutes"] > 0
    t[0] += live.WINDOW
    assert cl.post("/api/assistant/live", json={}).status_code == 200


def test_too_many_connects(c, monkeypatch):
    cl, live = c
    monkeypatch.setattr(live, "TOKENS", (2, 600))
    codes = [cl.post("/api/assistant/live", json={}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_no_key_and_google_down(c, monkeypatch):
    cl, live = c

    def down(*_):
        raise OSError("tarmoq")

    monkeypatch.setattr(live, "mint", down)
    r = cl.post("/api/assistant/live", json={})
    assert r.status_code == 503 and r.json()["code"] == "upstream"
    monkeypatch.delenv("GEMINI_API_KEY")
    assert cl.post("/api/assistant/live", json={}).json()["code"] == "no_key"


def test_app_can_run_every_tool(c):
    """AI chaqira oladigan har vositaning ilovada bajaruvchisi bor."""
    _, live = c
    src = WEB.read_text(encoding="utf-8")
    for f in live.TOOLS:
        assert f"  {f['name']}:" in src or f"  async {f['name']}(" in src or f"  {f['name']}(" in src, f["name"]
    for page in live.PAGES:
        assert f"'{page}'" in src, page
    names = [f["name"] for f in live.TOOLS]
    assert len(set(names)) == len(names) and {"price", "market", "news"} < set(names)
    assert "risk" not in names and "calc" not in live.PAGES and "calc" not in src          # kalkulyator olib tashlangan (egasi 2026-12-26)


def test_ai_knows_history_and_users_clock(c, monkeypatch):
    """Egasi: «1 oy oldingi ma'lumotlarni bilmayman deyapti» — vosita davr va sanani oladi, ko'rsatma esa bugungi kunni aytadi."""
    cl, live = c
    monkeypatch.setattr(live.K.time, "time", lambda: 1798318800.0)                       # 2026-12-26 21:00 UTC
    b = cl.post("/api/assistant/live", json={"tz": 300}).json()
    text = b["setup"]["systemInstruction"]["parts"][0]["text"]
    assert "2026-12-27, yakshanba, soat 02:00" in text and "bilmayman" in text and "kalkulyator" in text
    price = next(f for f in b["setup"]["tools"][0]["functionDeclarations"] if f["name"] == "price")
    assert {"period", "date", "time"} <= set(price["parameters"]["properties"]) and "year" in price["parameters"]["properties"]["period"]["enum"]


def test_model_waits_for_the_tool(c):
    """BLOCKING bo'lmasa model bitta savolga vositani ikki marta chaqiradi (ekranda ikkita bir xil karta) va kechroq gapiradi."""
    _, live = c
    for m in live.MODELS:
        kinds = {f.get("behavior") for f in live.setup(m, "x", "uz")["tools"][0]["functionDeclarations"]}
        assert kinds == ({None} if m.startswith("gemini-3.1") else {"BLOCKING"}), m
    assert all("behavior" not in f for f in live.TOOLS)


def test_busy_model_is_skipped(c, monkeypatch, caplog):
    """Google bitta modelni cheklasa, ilova darhol keyingisi bilan davom etadi va boshqalar ham uni chetlab o'tadi."""
    cl, live = c
    first, second = live.MODELS[0], live.MODELS[1]
    ask = lambda **b: cl.post("/api/assistant/live", json=b)  # noqa: E731
    assert ask().json()["model"] == first
    r = ask(skip=[first], busy=first, why=1011).json()
    assert r["model"] == second and r["setup"]["model"] == f"models/{second}" and "band (1011)" in caplog.text
    assert ask().json()["model"] == second                                                # boshqa odam ham kutib qolmaydi
    t = live.time.time() + live.BUSY + 1
    monkeypatch.setattr(live.time, "time", lambda: t)
    assert ask().json()["model"] == first                                                 # muddat o'tdi
    r = ask(skip=list(live.MODELS))
    assert r.status_code == 503 and r.json()["code"] == "busy"
    ask(busy="gpt; DROP", why="x")                                                        # begona nom hech narsani o'zgartirmaydi
    assert ask().json()["model"] == first


def test_self_check_picks_a_working_model(c, monkeypatch, caplog):
    _, live = c

    def probe(key, cand, ask=""):
        if cand["model"] != "gemini-3.8-live":
            raise RuntimeError(f"rad etildi {key}")
        return True, "ovoz 2.0 s"

    monkeypatch.setattr(live, "probe", probe)
    live.check()
    assert live.now_live["model"] == "gemini-3.8-live" and live.now_live["lang"] is True
    assert "MAXFIY-KALIT" not in caplog.text and "ishlaydi" in caplog.text


def test_self_check_speaks_back_what_it_heard(c):
    """Serverning o'z sinovi: yozma savol, vosita, so'ng o'sha javob ovozi 16 kHz qilib mikrofondan kelgandek qaytariladi."""
    import array
    import base64
    import json

    _, live = c
    pcm = array.array("h", [1000 * (i % 7) for i in range(2400)]).tobytes()
    say = lambda **k: json.dumps({"serverContent": {"modelTurn": {"parts": [{"inlineData": {"data": base64.b64encode(pcm).decode()}}]}, "turnComplete": True, **k}})  # noqa: E731

    class Ws:
        sent, replies = [], [json.dumps({"toolCall": {"functionCalls": [{"id": "1", "name": "price", "args": {"coin": "BTC"}}]}}), say(outputTranscription={"text": "Salom"})]

        def recv(self, timeout): return self.replies.pop(0)

        def send(self, m): self.sent.append(json.loads(m))

    ws = Ws()
    got = live.hear(ws, live.time.time() + 5)
    assert got["tools"] == ["price(BTC)"] and got["ai"] == "Salom" and got["pcm"] == pcm
    assert ws.sent[0]["toolResponse"]["functionResponses"][0]["id"] == "1"
    mic = array.array("h", live.to_mic(pcm))
    assert abs(len(mic) - 1600) <= 2 and max(mic) <= 6000 and mic[0] == 0
