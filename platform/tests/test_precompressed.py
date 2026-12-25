"""Siqilgan fayllar: brauzer Brotli tushunsa tayyori beriladi, bo'lmasa oddiysi. API kirilmaganga 401 beradi, HTML emas."""
import os

os.environ.setdefault("DATABASE_URL", "sqlite://")
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from starlette.middleware.gzip import GZipMiddleware  # noqa: E402

from app.precompressed import PrecompressedFiles, _accepted  # noqa: E402


def _client(tmp_path):
    (tmp_path / "a.js").write_text("x" * 5000)
    (tmp_path / "a.js.br").write_bytes(b"BR-DATA")
    (tmp_path / "b.css").write_text("y" * 5000)
    app = FastAPI()
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.mount("/assets", PrecompressedFiles(directory=tmp_path))
    return TestClient(app)


def test_brotli_tayyori_beriladi(tmp_path):
    with _client(tmp_path).stream("GET", "/assets/a.js", headers={"accept-encoding": "gzip, br"}) as r:
        assert r.headers["content-encoding"] == "br"
        assert "javascript" in r.headers["content-type"]
        assert r.headers["vary"] == "Accept-Encoding"
        assert b"".join(r.iter_raw()) == b"BR-DATA"


def test_brotli_yoq_bolsa_oddiysi(tmp_path):
    c = _client(tmp_path)
    assert c.get("/assets/a.js", headers={"accept-encoding": "gzip"}).text == "x" * 5000
    assert c.get("/assets/b.css", headers={"accept-encoding": "gzip, br"}).headers["content-encoding"] == "gzip"
    assert c.get("/assets/yoq.js", headers={"accept-encoding": "br"}).status_code == 404
    assert c.get("/assets/../main.py", headers={"accept-encoding": "br"}).status_code == 404


def test_rad_etilgan_tur():
    assert _accepted("gzip, br;q=0") == {"gzip"}
    assert _accepted("br;q=1.0, *") == {"br", "*"}


def test_api_kirilmaganga_401():
    from app.main import app
    c = TestClient(app, follow_redirects=False)
    r = c.get("/api/balance")
    assert r.status_code == 401 and r.headers["content-type"].startswith("application/json")
    assert c.get("/keys").status_code in (303, 404)
