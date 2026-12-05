import asyncio
from types import SimpleNamespace as NS

import pytest
from telethon import errors, types

from apexbot.forwarder import MessageMapStore, ad_reason, clean_signal_text, copy_message, format_signal, invite_hash_from_link
from apexbot.parser import parse_signal


class FakeClient:
    def __init__(self, fail=None):
        self.sent, self.fail, self.next_id = [], list(fail or []), 100

    async def _send(self, kind, dest, payload, **kw):
        if self.fail:
            raise self.fail.pop(0)
        self.next_id += 1
        self.sent.append((kind, payload, kw.get("reply_to")))
        return NS(id=self.next_id)

    async def send_message(self, dest, text, **kw): return await self._send("text", dest, text, **kw)
    async def send_file(self, dest, media, **kw): return await self._send("file", dest, media, **kw)


def msg(mid, text="salom", media=None, reply_to=None, noforwards=False):
    return NS(id=mid, message=text, entities=None, media=media, noforwards=noforwards, reply_markup=None,
              reply_to=NS(reply_to_msg_id=reply_to) if reply_to else None)


def run(coro): return asyncio.run(coro)


@pytest.fixture
def store(tmp_path):
    s = MessageMapStore(tmp_path / "m.sqlite3"); yield s; s.close()


def test_invite_hash():
    assert invite_hash_from_link("https://t.me/+AbC-12_x") == "AbC-12_x"
    assert invite_hash_from_link("https://t.me/joinchat/XYZ") == "XYZ"
    with pytest.raises(ValueError):
        invite_hash_from_link("https://t.me/kanal")


def test_text_copied_and_reply_linked_to_copied_parent(store):
    c = FakeClient()
    assert run(copy_message(c, "dest", msg(1), -100, "A", store)) == 101
    assert run(copy_message(c, "dest", msg(2, reply_to=1), -100, "A", store)) == 102
    assert c.sent[1] == ("text", "salom", 101)


def test_protected_skipped_and_reply_to_uncopied_parent_copied_without_link(store):
    c = FakeClient()
    assert run(copy_message(c, "dest", msg(6, noforwards=True), -100, "A", store)) is None
    assert run(copy_message(c, "dest", msg(7), -100, "A", store, chat_protected=True)) is None
    assert c.sent == []
    assert run(copy_message(c, "dest", msg(5, reply_to=4), -100, "A", store)) == 101
    assert c.sent[0][2] is None  # ota xabar yo'q: javobsiz nusxalanadi


def test_rejected_entities_fall_back_to_plain_text(store):
    c = FakeClient(fail=[errors.EntityBoundsInvalidError(request=None)])
    m = msg(8)
    m.entities = [NS()]
    assert run(copy_message(c, "dest", m, -100, "A", store)) == 101


def test_media_sent_as_file_and_webpage_as_text(store):
    c = FakeClient()
    photo = types.MessageMediaPhoto()
    run(copy_message(c, "dest", msg(1, media=photo), -100, "A", store))
    run(copy_message(c, "dest", msg(2, media=types.MessageMediaWebPage(webpage=None)), -100, "A", store))
    assert [s[0] for s in c.sent] == ["file", "text"]


def test_flood_wait_retries_once_and_rpc_error_skips(store, monkeypatch):
    async def no_sleep(_): pass
    monkeypatch.setattr(asyncio, "sleep", no_sleep)
    flood = errors.FloodWaitError(request=None, capture=3)
    c = FakeClient(fail=[flood])
    assert run(copy_message(c, "dest", msg(1), -100, "A", store)) == 101
    c2 = FakeClient(fail=[errors.ChatWriteForbiddenError(request=None)])
    assert run(copy_message(c2, "dest", msg(2), -100, "A", store)) is None
    assert store.get(-100, 2) is None


def test_empty_message_skipped(store):
    assert run(copy_message(FakeClient(), "dest", msg(1, text=""), -100, "A", store)) is None


JTO = "📈 JTO LONG плечо x25\n\nТочка входа: рынок (0.3388)\n\nТаргет 1: 0.3423\nТаргет 2: 0.3474\n\nСтоп: 0.3202\n\n➡️ Открыть сделку"


@pytest.mark.parametrize("text", [
    "🫴МАССОВАЯ РАЗДАЧА 2000 USDT для МОЕЙ АУДИТОРИИ", "500$ от BINGX💰 на торговый счет😊",
    "Регистрируйся по ссылке", "Новости: https://example.com/abc", "Бонус на депозит",
])
def test_ads_detected(text):
    assert ad_reason(text)


@pytest.mark.parametrize("text", ["Всем привет 🤝", "Открыл сделку в лонг с 20 плечом по GRASS и JTO", "Bitcoin va stavka masalasi: bozor nima kutmoqda"])
def test_normal_posts_pass(text):
    assert ad_reason(text) is None


def test_ad_skipped_and_signal_copied_without_cta_line(store):
    c = FakeClient()
    assert run(copy_message(c, "dest", msg(1, text="500$ от BINGX💰"), -100, "A", store, block_ads=True)) is None
    assert run(copy_message(c, "dest", msg(2, text=JTO), -100, "A", store, block_ads=True)) == 101
    assert "Открыть сделку" not in c.sent[0][1] and "Стоп: 0.3202" in c.sent[0][1]
    assert run(copy_message(c, "dest", msg(3, text="500$ от BINGX💰"), -100, "A", store, block_ads=False)) == 102


def test_clean_signal_text():
    assert clean_signal_text(JTO).endswith("Стоп: 0.3202")


# ---- izohlar ----
from apexbot.forwarder import comment_allowed


class KwClient(FakeClient):
    async def _send(self, kind, dest, payload, **kw):
        self.next_id += 1
        self.sent.append((kind, dest, payload, kw.get("reply_to"), kw.get("comment_to")))
        return NS(id=self.next_id)


def test_comment_goes_under_copied_post_and_reply_to_comment_threads(store):
    c = KwClient()
    assert run(copy_message(c, "kanal", msg(50, "TP1 olindi"), -200, "guruh", store, comment_to=777, thread_destination="guruhim")) == 101
    assert c.sent[0] == ("text", "kanal", "TP1 olindi", None, 777)
    assert run(copy_message(c, "kanal", msg(51, "TP2", reply_to=50), -200, "guruh", store, comment_to=777, thread_destination="guruhim")) == 102
    assert c.sent[1] == ("text", "guruhim", "TP2", 101, None)


def test_comment_ad_filtered(store):
    c = KwClient()
    assert run(copy_message(c, "kanal", msg(52, "Bonus uchun bybit da ro'yxatdan o'ting"), -200, "g", store, block_ads=True, comment_to=1)) is None
    assert c.sent == []


def test_comment_author_filter():
    admin_as_channel = NS(from_id=NS(channel_id=10))
    anonymous_admin = NS(from_id=NS(channel_id=20))
    user = NS(from_id=NS(user_id=5))
    assert comment_allowed(admin_as_channel, 10, 20, "admins")
    assert comment_allowed(anonymous_admin, 10, 20, "admins")
    assert not comment_allowed(user, 10, 20, "admins")
    assert comment_allowed(user, 10, 20, "all")


# ---- signal formati ----
WLD = ("📉 WLD SHORT плечо x25\n\nТочка входа: рынок (0.2211)\n\nТаргет 1: 0.2187\nТаргет 2: 0.2154\nТаргет 3: 0.2061\n\n"
       "Стоп: 0.2334\n\nМоя маржа: 20$\nБанк марафона: 222.03$")
WLD_OUT = ("🔴 $WLD -> SHORT\n❇️Kirish nuqtasi : 0.2211\n✅Take Profit: 0.2187, 0.2154, 0.2061\n🛑Stop Loss: 0.2334\n\n"
           "🤖Signal #34 | 25x | stop 5.56%\n\n📲 https://apex-trader-production-9893bde3.up.railway.app/signals")
FMT = {"start": 34, "link": "https://apex-trader-production-9893bde3.up.railway.app/signals"}


def test_format_signal_short_matches_channel_style():
    assert format_signal(parse_signal(WLD), WLD, 34) == WLD_OUT


def test_format_signal_long_without_leverage():
    out = format_signal(parse_signal("$ORDI -> LONG\nТочка входа: 2.64692\nТаргеты: 2.723, 2.786, 2.879\nСтоп: 2.503"), "$ORDI -> LONG", 7, "")
    assert out == "🟢 $ORDI -> LONG\n❇️Kirish nuqtasi : 2.64692\n✅Take Profit: 2.723, 2.786, 2.879\n🛑Stop Loss: 2.503\n\n🤖Signal #7 | stop 5.44%"


def test_signals_reformatted_numbered_and_counter_kept_on_failure(store):
    c = FakeClient()
    assert run(copy_message(c, "dest", msg(1, text=WLD), -100, "A", store, block_ads=True, signal_format=FMT)) == 101
    assert c.sent[0][1] == WLD_OUT and "маржа" not in c.sent[0][1]
    assert run(copy_message(c, "dest", msg(2, text="Всем привет"), -100, "A", store, block_ads=True, signal_format=FMT)) == 102
    assert c.sent[1][1] == "Всем привет"  # oddiy post o'zgarmaydi
    c.fail = [errors.RPCError(None, "X")]   # yuborilmagan signal raqam olmaydi
    assert run(copy_message(c, "dest", msg(3, text=JTO), -100, "A", store, block_ads=True, signal_format=FMT)) is None
    assert run(copy_message(c, "dest", msg(4, text=JTO), -100, "A", store, block_ads=True, signal_format=FMT)) == 103
    assert "🤖Signal #35 | 25x" in c.sent[-1][1] and "🟢 $JTO -> LONG" in c.sent[-1][1]
