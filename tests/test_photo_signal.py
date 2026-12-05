import asyncio
from types import SimpleNamespace as NS

import pytest
from telethon import types

from apexbot import photo_signal
from apexbot.forwarder import MessageMapStore, copy_message
from apexbot.photo_signal import PhotoSignalError, build_signal, parse_open_text, parse_screenshot

# tesseract'ning haqiqiy chiqishi (birja skrinshoti, ruscha matn lotin harflari bilan buzilgan)
OCR = """< LTCUSDT v

Tpaouk Kapta nukBugaunn

NocnegHar weHa VY

39.27

$39.21 -0.10%
LleHa MapKupoBku 39.29

Make. 24u. 41.17
Mun. 244 38.90
"""
TEXT = "Открыла шорт: 20х 80$ \nСтоп: 41.30 😊"


def test_parse_open_text():
    assert parse_open_text(TEXT) == {"side": "SHORT", "leverage": 20, "stop": 41.30}
    assert parse_open_text("Открыл лонг x15\nСтоп: 2.5")["side"] == "LONG"
    assert parse_open_text("Всем привет") is None
    with pytest.raises(PhotoSignalError):
        parse_open_text("Открыла шорт 20х")  # stop yo'q


def test_parse_screenshot():
    assert parse_screenshot(OCR) == ("LTC", 39.27)
    with pytest.raises(PhotoSignalError):
        parse_screenshot("hech narsa 39.27")


def test_build_signal_targets_1_2_3_r():
    sig = build_signal(parse_open_text(TEXT), "LTC", 39.27)
    assert sig.targets == (37.24, 35.21, 33.18) and sig.stop == 41.30 and sig.side == "SHORT"


@pytest.mark.parametrize("stop", [38.0, 39.30, 80.0])  # stop noto'g'ri tomonda / juda yaqin / juda uzoq
def test_build_signal_rejects_bad_reads(stop):
    with pytest.raises(PhotoSignalError):
        build_signal({"side": "SHORT", "leverage": 20, "stop": stop}, "LTC", 39.27)


class PhotoClient:
    def __init__(self):
        self.sent, self.me, self.next_id = [], [], 100

    async def download_media(self, message, file=None): return b"img"

    async def send_message(self, dest, text, **kw):
        if dest == "me":
            self.me.append(text)
            return NS(id=1)
        self.next_id += 1
        self.sent.append(("text", text))
        return NS(id=self.next_id)

    async def send_file(self, dest, media, **kw):
        self.next_id += 1
        self.sent.append(("file", kw.get("caption")))
        return NS(id=self.next_id)


def photo_msg(mid, text):
    return NS(id=mid, message=text, entities=None, media=types.MessageMediaPhoto(), noforwards=False, reply_markup=None, reply_to=None)


FMT = {"start": 35, "link": "https://example.org/signals", "tp_rr": [1, 2, 3]}


def test_photo_signal_published_in_our_format(tmp_path, monkeypatch):
    async def fake_ocr(data, timeout=40): return OCR
    monkeypatch.setattr(photo_signal, "ocr_image", fake_ocr)
    store, c = MessageMapStore(tmp_path / "m.sqlite3"), PhotoClient()
    assert asyncio.run(copy_message(c, "dest", photo_msg(1, TEXT), -100, "A", store, block_ads=True, signal_format=FMT)) == 101
    assert c.sent[0] == ("text", "🔴 $LTC -> SHORT\n❇️Kirish nuqtasi : 39.27\n✅Take Profit: 37.24, 35.21, 33.18\n🛑Stop Loss: 41.3\n\n"
                                 "🤖Signal #35 | 20x | stop 5.17%\n\n📲 https://example.org/signals")
    assert store.peek_counter("signal", 35) == 36


def test_unreadable_photo_goes_to_owner_not_channel(tmp_path, monkeypatch):
    async def bad_ocr(data, timeout=40): return "xira rasm"
    monkeypatch.setattr(photo_signal, "ocr_image", bad_ocr)
    store, c = MessageMapStore(tmp_path / "m.sqlite3"), PhotoClient()
    assert asyncio.run(copy_message(c, "dest", photo_msg(1, TEXT), -100, "A", store, block_ads=True, signal_format=FMT)) is None
    assert c.sent == [] and "kanalga chiqarilmadi" in c.me[0]
    # oddiy rasmli post o'zgarishsiz nusxalanadi
    assert asyncio.run(copy_message(c, "dest", photo_msg(2, "Bozor bugun"), -100, "A", store, block_ads=True, signal_format=FMT)) == 101
