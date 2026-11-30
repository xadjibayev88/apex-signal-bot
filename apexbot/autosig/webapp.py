"""Ilova uchun HTTP: JSON API + tayyor veb-panel (telefon brauzeri yoki Telegram Mini App ichida ochiladi).

GET /api/signals   ochiq va oxirgi 100 ta yopilgan signal
GET /api/stats     kun / hafta / oy / umumiy statistika
GET /              veb-panel (har 15 soniyada yangilanadi)
Faqat o'qish uchun; kalit yoki shaxsiy ma'lumot chiqmaydi. CORS ochiq — boshqa ilova ham shu API'dan o'qiy oladi.
"""
from __future__ import annotations

import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import stats

log = logging.getLogger("apexbot.autosig")
PAGE = (Path(__file__).with_name("panel.html")).read_text(encoding="utf-8")


def read_state(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"open": [], "closed": []}


def payload(path: Path, route: str) -> dict | None:
    data = read_state(path)
    if route == "/api/signals":
        return {"open": data.get("open", []), "closed": list(reversed(data.get("closed", [])))[:100]}
    if route == "/api/stats":
        return {**stats.periods(data.get("closed", [])), "open": len(data.get("open", []))}
    return None


def serve(path: Path, host: str, port: int) -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            route = self.path.split("?", 1)[0]
            if route in ("/", "/index.html"):
                body, ctype = PAGE.encode(), "text/html; charset=utf-8"
            else:
                data = payload(path, route)
                if data is None:
                    self.send_error(404)
                    return
                body, ctype = json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8"
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):  # jim
            pass

    srv = ThreadingHTTPServer((host, port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True, name="autosig-web").start()
    log.info("Avto-signal paneli: http://%s:%s", host, port)
    return srv
