"""Bazaning kunlik shifrlangan nusxasi va uni tiklash (xalqaro beta, 2026-12-23).

Yoqish: BACKUP_KEY (Fernet kaliti) va BACKUP_CHAT_ID (faqat egasi ko'radigan Telegram chati). Biri bo'lmasa — o'chiq.
Fayl BACKUP_KEY'siz ochilmaydi. API kalitlari fayl ichida ham ENCRYPTION_KEY bilan shifrlangan holda qoladi, shuning uchun
ikkala kalit ham serverdan tashqarida (parol menejerida) saqlanishi SHART.

Kalit yaratish:  python -m app.backup key
Tekshirish:      python -m app.backup verify nusxa.apexbak
Tiklash:         DATABASE_URL=<BO'SH baza> python -m app.backup restore nusxa.apexbak
"""
from __future__ import annotations

import gzip
import json
import logging
import os
import sys
import threading
import time
from base64 import b64decode, b64encode
from datetime import date, datetime, timezone

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import func, select, text

from . import db as D
from .autosig.models import AutoState

log = logging.getLogger("apex.backup")
MAX_BYTES = 49_000_000                 # Telegram bot fayl chegarasi 50 MB
STATE = "backup:last"


def _pack(v):
    if isinstance(v, datetime):
        return {"$dt": v.isoformat()}
    if isinstance(v, date):
        return {"$d": v.isoformat()}
    if isinstance(v, (bytes, memoryview)):
        return {"$b": b64encode(bytes(v)).decode()}
    raise TypeError(type(v).__name__)


def _unpack(o: dict):
    if len(o) == 1:
        k, v = next(iter(o.items()))
        if k == "$dt":
            return datetime.fromisoformat(v)
        if k == "$d":
            return date.fromisoformat(v)
        if k == "$b":
            return b64decode(v)
    return o


def dump(engine=None) -> bytes:
    """Barcha jadvallar bitta izchil o'qishda; natija gzip JSON (shifrlanmagan)."""
    engine = engine or D.engine
    out: dict = {"v": 1, "at": datetime.now(timezone.utc).isoformat(), "tables": {}}
    con = engine.connect()
    if engine.dialect.name == "postgresql":
        con = con.execution_options(isolation_level="REPEATABLE READ")
    with con, con.begin():
        for t in D.Base.metadata.sorted_tables:
            out["tables"][t.name] = {"cols": [c.name for c in t.columns], "rows": [list(r) for r in con.execute(select(t))]}
    return gzip.compress(json.dumps(out, default=_pack, ensure_ascii=False, separators=(",", ":")).encode())


def seal(raw: bytes, key: str) -> bytes:
    return Fernet(key.encode()).encrypt(raw)


def unseal(blob: bytes, key: str) -> dict:
    try:
        raw = Fernet(key.encode()).decrypt(blob)
    except InvalidToken:
        raise ValueError("BACKUP_KEY bu faylga mos emas yoki fayl buzilgan") from None
    return json.loads(gzip.decompress(raw), object_hook=_unpack)


def counts(data: dict) -> dict[str, int]:
    return {k: len(v["rows"]) for k, v in data["tables"].items()}


def restore(data: dict, engine=None) -> dict[str, int]:
    """Faqat BO'SH bazaga tiklaydi: ma'lumoti bor bazaga hech qachon yozmaydi."""
    engine = engine or D.engine
    D.Base.metadata.create_all(engine)
    tables = D.Base.metadata.sorted_tables
    unknown = [n for n, v in data["tables"].items() if v["rows"] and n not in {t.name for t in tables}]
    if unknown:
        raise ValueError(f"nusxada bu versiya bilmaydigan jadvallar bor: {', '.join(unknown)}")
    with engine.begin() as con:
        for t in tables:
            if con.scalar(select(func.count()).select_from(t)):
                raise ValueError(f"baza bo'sh emas ({t.name}): tiklash to'xtatildi")
        for t in tables:
            part = data["tables"].get(t.name)
            if not part or not part["rows"]:
                continue
            con.execute(t.insert(), [dict(zip(part["cols"], r)) for r in part["rows"]])
            pk = list(t.primary_key.columns)
            if engine.dialect.name == "postgresql" and len(pk) == 1 and pk[0].type.python_type is int:
                con.execute(text("SELECT setval(pg_get_serial_sequence(:t, :c), (SELECT max(%s) FROM %s))" % (pk[0].name, t.name))
                            .bindparams(t=t.name, c=pk[0].name))
    return counts(data)


def configured() -> bool:
    return bool(os.environ.get("BACKUP_KEY") and os.environ.get("BACKUP_CHAT_ID"))


def run_once(send=None) -> int:
    """Nusxa oladi, o'zini tekshiradi va yuboradi. Hajmini (bayt) qaytaradi."""
    from . import auth as au
    key = os.environ["BACKUP_KEY"]
    blob = seal(dump(), key)
    n = counts(unseal(blob, key))                        # ochilmaydigan nusxa yuborilmaydi
    if len(blob) > MAX_BYTES:
        raise RuntimeError(f"nusxa juda katta: {len(blob)} bayt")
    name = datetime.now(timezone.utc).strftime("apextrader-%Y%m%d-%H%M.apexbak")
    (send or au._tg_file)("sendDocument", "document", name, blob, "application/octet-stream", chat_id=os.environ["BACKUP_CHAT_ID"],
                          caption=f"🗄 Baza nusxasi (shifrlangan): {n.get('users', 0)} foydalanuvchi, {sum(n.values())} qator")
    with D.Session() as s:
        row = s.get(AutoState, STATE) or AutoState(key=STATE)
        row.value = str(int(time.time()))
        s.add(row)
        s.commit()
    return len(blob)


def due(now: float | None = None) -> bool:
    with D.Session() as s:
        row = s.get(AutoState, STATE)
    return (now or time.time()) - (int(row.value) if row else 0) >= 24 * 3600 - 600


def start() -> threading.Event | None:
    if not configured():
        log.warning("Kunlik zaxira nusxa O'CHIQ: BACKUP_KEY va BACKUP_CHAT_ID qo'yilmagan")
        return None
    stop = threading.Event()

    def loop():
        while not stop.wait(600):
            try:
                if due():
                    log.info("zaxira nusxa yuborildi: %s bayt", run_once())
            except Exception:
                log.exception("zaxira nusxa olinmadi")
                stop.wait(3000)
    threading.Thread(target=loop, daemon=True, name="backup").start()
    return stop


def main(argv: list[str]) -> int:
    if argv[:1] == ["key"]:
        print(Fernet.generate_key().decode())
        return 0
    if len(argv) == 2 and argv[0] in ("verify", "restore"):
        with open(argv[1], "rb") as f:
            data = unseal(f.read(), os.environ["BACKUP_KEY"])
        res = counts(data) if argv[0] == "verify" else restore(data)
        print(data["at"], *(f"{k}: {v}" for k, v in res.items() if v), sep="\n")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
