"""autosig.json: ochiq va yopilgan avto-signallar. Atomik yoziladi."""
from __future__ import annotations

import copy
import json
import os
import threading
from pathlib import Path


class Store:
    def __init__(self, path: Path):
        self.path = path
        self.lock = threading.RLock()
        self.data = {"next_id": 1, "open": [], "closed": [], "last_bar": {}, "cooldown": {}, "last_report": "", "paused": False}
        if path.exists():
            try:
                self.data.update(json.loads(path.read_text(encoding="utf-8")))
            except ValueError:
                path.rename(path.with_suffix(".broken"))

    def save(self) -> None:
        with self.lock:
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.data, ensure_ascii=False, indent=1), encoding="utf-8")
            os.replace(tmp, self.path)

    def snapshot(self) -> dict:
        with self.lock:
            return copy.deepcopy(self.data)

    def new_id(self) -> int:
        with self.lock:
            n = self.data["next_id"]
            self.data["next_id"] = n + 1
            return n

    def close(self, sig: dict) -> None:
        with self.lock:
            self.data["open"] = [s for s in self.data["open"] if s["id"] != sig["id"]]
            self.data["closed"] = (self.data["closed"] + [sig])[-5000:]
