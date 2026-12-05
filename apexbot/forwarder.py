"""Manba kanallardagi YANGI xabarlarni manzil kanaliga nusxalash (forward emas, manba nomi ko'rinmaydi).

Signal boti bilan BITTA Telegram ulanishida ishlaydi (alohida sessiya fayli shart emas, "database is locked" bo'lmaydi).
Xatti-harakat: eski xabarlar ko'chirilmaydi; javoblar nusxalangan ota xabarga ulanadi; himoyalangan postlar va
nusxalanmagan ota xabarga javoblar tashlab ketiladi. Logga xabar matni, havola yoki maxfiy ma'lumot yozilmaydi.
"""
from __future__ import annotations

import asyncio
import logging
import re
import sqlite3
from pathlib import Path

log = logging.getLogger("apexbot.forwarder")
MAX_FLOOD_WAIT = 120  # bundan uzun kutish so'ralsa xabar tashlab ketiladi


class MessageMapStore:
    """Manba xabar ID -> manzil xabar ID (javoblarni bog'lash uchun)."""

    def __init__(self, path: Path) -> None:
        self.connection = sqlite3.connect(str(path))
        self.connection.execute(
            """CREATE TABLE IF NOT EXISTS message_map (
                   source_chat_id INTEGER NOT NULL, source_message_id INTEGER NOT NULL,
                   destination_message_id INTEGER NOT NULL,
                   PRIMARY KEY (source_chat_id, source_message_id))""")
        self.connection.execute("CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL)")
        self.connection.commit()

    def get(self, chat_id: int, message_id: int):
        row = self.connection.execute(
            "SELECT destination_message_id FROM message_map WHERE source_chat_id = ? AND source_message_id = ?",
            (chat_id, message_id)).fetchone()
        return row[0] if row else None

    def put(self, chat_id: int, message_id: int, destination_id: int) -> None:
        with self.connection:
            self.connection.execute(
                "INSERT OR REPLACE INTO message_map VALUES (?, ?, ?)", (chat_id, message_id, destination_id))

    def peek_counter(self, name: str, start: int) -> int:
        """Keyingi raqam (hali band qilinmaydi): birinchi marta — start."""
        row = self.connection.execute("SELECT value FROM counters WHERE name = ?", (name,)).fetchone()
        return max(int(row[0]) + 1, start) if row else start

    def commit_counter(self, name: str, value: int) -> None:
        with self.connection:
            self.connection.execute("INSERT OR REPLACE INTO counters VALUES (?, ?)", (name, value))

    def close(self) -> None:
        self.connection.close()


AD_WORDS = re.compile(
    r"раздач|розыгрыш|конкурс|бонус|промокод|реферал|партн[её]р|регистрир|регистрац|депозит|giveaway|airdrop|"
    r"bingx|bybit|okx|mexc|bitget|kucoin|gate\.io|подпис(ывай|аться|ка)|переходи|жми|kazino|казино|ставк[аи] на", re.I)
URL_RE = re.compile(r"(?:https?://|www\.|t\.me/)\S+", re.I)
CTA_LINE = re.compile(r"открыть сделку|открыть позицию|торговать здесь|ссылка|регистрац", re.I)


def clean_signal_text(text: str) -> str:
    """Signal matnidan begona havola/CTA satrlarini olib tashlaydi ("➡️ Открыть сделку" va h.k.)."""
    lines = [ln for ln in text.splitlines() if not CTA_LINE.search(ln) and not URL_RE.search(ln)]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


DEFAULT_SIGNAL_LINK = "https://apex-trader-production-9893bde3.up.railway.app/signals"
LEVERAGE_RE = re.compile(r"плечо\s*[xх×]?\s*(\d{1,3})|\b[xх×](\d{1,3})\b|\b(\d{1,3})\s*[xх×]\b", re.I)


def _price(x: float) -> str:
    return f"{x:.10f}".rstrip("0").rstrip(".")


def format_signal(sig, source_text: str, number: int, link: str = DEFAULT_SIGNAL_LINK) -> str:
    """Manba signalini kanalimiz formatiga o'giradi («Моя маржа», «Банк марафона» va havolalar tushib qoladi).

    🟢 $ORDI -> LONG / ❇️Kirish nuqtasi / ✅Take Profit / 🛑Stop Loss / 🤖Signal #N | 16x | stop 5.44% / 📲 havola
    """
    ticker = sig.symbol[:-4] if sig.symbol.endswith("USDT") else sig.symbol
    head = next((ln for ln in source_text.splitlines() if re.search(r"\b(LONG|SHORT)\b", ln, re.I)), "")
    lev = LEVERAGE_RE.search(head)
    lev_txt = f" | {next(g for g in lev.groups() if g)}x" if lev else ""
    stop_pct = abs(sig.stop - sig.entry) / sig.entry * 100
    lines = [
        f"{'🟢' if sig.side == 'LONG' else '🔴'} ${ticker} -> {sig.side}",
        f"❇️Kirish nuqtasi : {_price(sig.entry)}",
        f"✅Take Profit: {', '.join(_price(t) for t in sig.targets)}",
        f"🛑Stop Loss: {_price(sig.stop)}",
        "",
        f"🤖Signal #{number}{lev_txt} | stop {stop_pct:.2f}%",
    ]
    if link:
        lines += ["", f"📲 {link}"]
    return "\n".join(lines)


def ad_reason(text: str, has_link_entities: bool = False, has_buttons: bool = False) -> str | None:
    """Reklama bo'lsa sababini qaytaradi, aks holda None. Signal xabarlari bu yerga kelmaydi (ular tozalab nusxalanadi)."""
    m = AD_WORDS.search(text or "")
    if m:
        return f"reklama so'zi: {m.group(0).lower()}"
    if URL_RE.search(text or "") or has_link_entities:
        return "tashqi havola"
    if has_buttons:
        return "havolali tugma"
    return None


def invite_hash_from_link(link: str) -> str:
    match = re.search(r"(?:t\.me/\+|t\.me/joinchat/)([A-Za-z0-9_-]+)", link)
    if not match:
        raise ValueError("taklif havolasi noto'g'ri formatda")
    return match.group(1)


async def resolve_source(client, link: str, submit_join_request: bool):
    """Manba chat obyektini qaytaradi; admin tasdig'i kutilayotgan bo'lsa None."""
    from telethon import errors, types
    from telethon.tl.functions.messages import CheckChatInviteRequest, ImportChatInviteRequest

    if not re.search(r"t\.me/(\+|joinchat/)", link):  # ochiq kanal: @nom yoki t.me/nom
        return await client.get_entity(link)
    invite_hash = invite_hash_from_link(link)
    checked = await client(CheckChatInviteRequest(invite_hash))
    if isinstance(checked, types.ChatInviteAlready):
        return checked.chat
    request_needed = getattr(checked, "request_needed", False)
    if request_needed and not submit_join_request:
        raise RuntimeError("admin tasdig'i kerak (so'rov yuborilmadi)")
    try:
        updates = await client(ImportChatInviteRequest(invite_hash))
    except errors.InviteRequestSentError:
        return None
    except errors.UserAlreadyParticipantError:
        again = await client(CheckChatInviteRequest(invite_hash))
        if isinstance(again, types.ChatInviteAlready):
            return again.chat
        raise
    chats = getattr(updates, "chats", None) or []
    if not chats:
        raise RuntimeError("Telegram manba kanalni qaytarmadi")
    return chats[0]


async def copy_message(client, destination, message, source_chat_id: int, source_title: str,
                       store: MessageMapStore, chat_protected: bool = False, block_ads: bool = False,
                       comment_to: int | None = None, thread_destination=None, signal_format: dict | None = None):
    """Bitta xabarni nusxalaydi. Qaytaradi: manzil xabar ID yoki None (tashlab ketilgan).

    Izoh (comment) uchun: comment_to — manzil kanaldagi post ID (izoh shu postning muhokamasiga yoziladi);
    thread_destination — manzilning muhokama guruhi (izohga javob bo'lsa, nusxalangan izohga ulanadi)."""
    from telethon import errors, types

    from .parser import SignalError, parse_signal

    mid = message.id
    if chat_protected or getattr(message, "noforwards", False):
        log.warning("Himoyalangan xabar id=%s (%s): tashlab ketildi", mid, source_title)
        return None
    parent = None
    reply_to = getattr(getattr(message, "reply_to", None), "reply_to_msg_id", None)
    if reply_to is not None:
        parent = store.get(source_chat_id, reply_to)
        if parent is None:  # ota xabar nusxalanmagan: natija postlari yo'qolmasligi uchun javobsiz nusxalaymiz
            log.info("Javob id=%s (%s): ota xabar nusxalanmagan, javob bog'lanishisiz nusxalanadi", mid, source_title)
    text, entities, media = message.message or "", message.entities or None, message.media
    signal_number = None
    photo_done = False
    if signal_format and media is not None and isinstance(media, types.MessageMediaPhoto):
        res = await photo_signal_text(client, message, text, store, signal_format, source_title)
        if res == "skip":
            return None
        if res is not None:  # rasmli signal bizning formatga o'girildi: skrinshot o'rniga matn yuboriladi
            text, signal_number = res
            entities, media, photo_done = None, None, True
    if (block_ads or signal_format) and not photo_done:
        try:
            sig = parse_signal(text)
            is_signal = sig is not None
        except SignalError:
            sig, is_signal = None, True  # chala signal ham signal: tozalab o'tkazamiz
        if sig is not None and signal_format:  # to'liq signal: kanalimiz formatiga o'giriladi
            signal_number = store.peek_counter("signal", int(signal_format.get("start", 1)))
            text, entities = format_signal(sig, text, signal_number, signal_format.get("link", DEFAULT_SIGNAL_LINK)), None
        elif is_signal:  # signal qoladi, ichidagi begona havola va "Открыть сделку" satri olib tashlanadi
            text, entities = clean_signal_text(text), None
        elif block_ads:
            links = any(type(e).__name__ in ("MessageEntityTextUrl", "MessageEntityUrl") for e in (entities or []))
            reason = ad_reason(text, links, bool(getattr(message, "reply_markup", None)))
            if reason:
                log.info("Reklama filtri: id=%s (%s) o'tkazilmadi (%s)", mid, source_title, reason)
                return None

    if parent is not None and thread_destination is not None:   # izohga javob: muhokama guruhida nusxaga ulanadi
        target, where = thread_destination, {"reply_to": parent}
    elif comment_to is not None:                                # post ostidagi izoh
        target, where = destination, {"comment_to": comment_to}
    else:
        target, where = destination, {"reply_to": parent}

    async def send(ents=entities):
        if media and not isinstance(media, types.MessageMediaWebPage):
            return await client.send_file(target, media, caption=text, formatting_entities=ents, **where)
        if not text:
            return None
        return await client.send_message(target, text, formatting_entities=ents, link_preview=True, **where)

    async def send_safely():
        """Bezakli matn (maxsus emoji va h.k.) rad etilsa, oddiy matn bilan qayta yuboradi."""
        try:
            return await send()
        except errors.FloodWaitError:
            raise
        except errors.ChatForwardsRestrictedError:
            raise
        except errors.RPCError as e:
            if not entities:
                raise
            log.info("Bezakli matn rad etildi (%s): id=%s oddiy matn bilan qayta yuboriladi", type(e).__name__, mid)
            return await send(None)

    try:
        try:
            copied = await send_safely()
        except errors.FloodWaitError as e:  # Telegram "sekinroq" desa kutib, bir marta qayta urinamiz
            if e.seconds > MAX_FLOOD_WAIT:
                log.warning("FloodWait %ss, xabar id=%s (%s) tashlab ketildi", e.seconds, mid, source_title)
                return None
            log.info("FloodWait: %ss kutilmoqda", e.seconds)
            await asyncio.sleep(e.seconds + 1)
            copied = await send_safely()
    except errors.ChatForwardsRestrictedError:
        log.warning("Telegram nusxalashni taqiqlaydi: id=%s (%s)", mid, source_title)
        return None
    except errors.RPCError as e:
        log.warning("Telegram rad etdi: id=%s (%s, %s)", mid, source_title, type(e).__name__)
        return None
    except Exception as e:  # noqa: BLE001 — bitta xabar xatosi botni to'xtatmasin
        log.error("Kutilmagan xato: id=%s (%s, %s)", mid, source_title, type(e).__name__)
        return None
    if isinstance(copied, (list, tuple)):
        copied = copied[0] if copied else None
    if copied is None or getattr(copied, "id", None) is None:
        log.warning("Nusxalanadigan matn/media yo'q yoki ID qaytmadi: id=%s (%s)", mid, source_title)
        return None
    store.put(source_chat_id, mid, copied.id)
    if signal_number is not None:  # raqam faqat muvaffaqiyatli yuborilgan signalga band qilinadi
        store.commit_counter("signal", signal_number)
    log.info("Nusxalandi: id=%s (%s) -> %s%s", mid, source_title, copied.id, f" (javob: {parent})" if parent else "")
    return copied.id


async def photo_signal_text(client, message, text: str, store: MessageMapStore, signal_format: dict, source_title: str):
    """Rasmli qisqa signal («Открыла шорт: 20х / Стоп: 41.30» + skrinshot) -> (matn, raqam).

    Signal emas — None (oddiy nusxalanadi). O'qib bo'lmasa — egasiga Saved Messages'ga yuboriladi, "skip" qaytadi."""
    from .photo_signal import PhotoSignalError, build_signal, ocr_image, parse_open_text, parse_screenshot

    try:
        info = parse_open_text(text)
        if info is None:
            return None
        data = await client.download_media(message, file=bytes)
        ticker, entry = parse_screenshot(await ocr_image(data))
        sig = build_signal(info, ticker, entry, tuple(signal_format.get("tp_rr") or (1, 2, 3)))
    except PhotoSignalError as e:
        log.warning("Rasmli signal id=%s (%s) kanalga chiqmadi: %s", message.id, source_title, e)
        try:
            await client.send_message("me", f"⚠️ Rasmli signal kanalga chiqarilmadi ({source_title}): {e}.\nQo'lda tekshiring:\n\n{text}")
        except Exception:  # noqa: BLE001
            pass
        return "skip"
    number = store.peek_counter("signal", int(signal_format.get("start", 1)))
    head = f"{sig.side} {info['leverage']}x" if info.get("leverage") else sig.side
    return format_signal(sig, head, number, signal_format.get("link", DEFAULT_SIGNAL_LINK)), number


async def attach(client, fcfg: dict, db_path: Path) -> list[str]:
    """Manbalarga tinglovchilarni ulaydi. Qaytaradi: foydalanuvchiga ko'rsatiladigan holat satrlari."""
    from telethon import events

    report, sources = [], []
    for i, link in enumerate(fcfg.get("sources", []), 1):
        try:
            src = await resolve_source(client, link, submit_join_request=(link == fcfg.get("request_join")))
        except Exception as e:  # noqa: BLE001 — bitta manba ulanmasa qolganlari ishlayversin
            report.append(f"manba {i}: ulanmadi ({type(e).__name__}: {str(e)[:80]})")
            continue
        if src is None:
            report.append(f"manba {i}: qo'shilish so'rovi yuborildi, admin tasdig'i kutilmoqda (tasdiqlangach botni qayta ishga tushiring)")
            continue
        sources.append(src)
        report.append(f"manba {i}: {getattr(src, 'title', 'kanal')} ulandi")
    if not sources:
        return report + ["nusxalash yoqilmadi: birorta manba ulanmadi"]
    destination = await client.get_entity(fcfg["destination"])
    store = MessageMapStore(db_path)
    lock = asyncio.Lock()  # ota xabar javobdan oldin nusxalanib, yozib qo'yilishi uchun ketma-ket

    async def on_new(event) -> None:
        chat = event.chat
        title = getattr(chat, "title", "manba kanal")
        if event.chat_id is None:
            return
        media = type(event.message.media).__name__ if event.message.media else "yo'q"
        log.info("Yangi xabar id=%s (%s, media=%s)", event.message.id, title, media)
        async with lock:
            await copy_message(client, destination, event.message, event.chat_id, title, store,
                               chat_protected=bool(getattr(chat, "noforwards", False)),
                               block_ads=bool(fcfg.get("block_ads", True)), signal_format=signal_format)

    signal_format = ({"start": int(fcfg.get("signal_start", 34)), "link": fcfg.get("signal_link", DEFAULT_SIGNAL_LINK),
                      "tp_rr": fcfg.get("tp_rr", [1, 2, 3])}
                     if fcfg.get("format_signals", True) else None)
    for src in sources:
        client.add_event_handler(on_new, events.NewMessage(chats=src))
    if fcfg.get("copy_comments", False):
        report += await attach_comments(client, fcfg, sources, destination, store, lock)
    report.append(f"nusxalash yoqildi: {len(sources)} manba -> manzil kanal"
                  + (" (reklama filtri yoqilgan)" if fcfg.get("block_ads", True) else "")
                  + (f" · signallar bizning formatda (keyingisi #{store.peek_counter('signal', signal_format['start'])})" if signal_format else ""))
    return report


# ---------------- Izohlarni (comment) ko'chirish ----------------
async def linked_group(client, channel):
    """Kanalning muhokama guruhi (izohlar shu yerda turadi) yoki None."""
    from telethon.tl.functions.channels import GetFullChannelRequest
    full = await client(GetFullChannelRequest(channel))
    linked = getattr(full.full_chat, "linked_chat_id", None)
    if not linked:
        return None
    return next((c for c in full.chats if c.id == linked), None) or await client.get_entity(linked)


def comment_allowed(message, source_channel_id: int, group_id: int, comments_from: str) -> bool:
    """"admins" (standart): faqat kanal nomidan yoki anonim admin yozgan izohlar; "all": hammasi."""
    if comments_from == "all":
        return True
    peer = getattr(message, "from_id", None)
    channel_id = getattr(peer, "channel_id", None)
    return peer is None or channel_id in (source_channel_id, group_id)


async def attach_comments(client, fcfg: dict, sources, destination, store: MessageMapStore, lock) -> list[str]:
    """Manba postlar ostidagi izohlarni manzil postning izohlariga ko'chiradi."""
    from telethon import events, utils
    from telethon.tl.functions.channels import JoinChannelRequest

    report = []
    dest_group = await linked_group(client, destination)
    if dest_group is None:
        return ["izohlar ko'chirilmaydi: manzil kanalda izohlar (muhokama guruhi) yoqilmagan"]
    comments_from = fcfg.get("comments_from", "admins")
    top_cache: dict[tuple[int, int], int | None] = {}   # (guruh, guruhdagi post nusxasi) -> kanal post ID

    for src in sources:
        title = getattr(src, "title", "manba")
        try:
            group = await linked_group(client, src)
        except Exception as e:  # noqa: BLE001
            report.append(f"{title}: izohlar guruhi aniqlanmadi ({type(e).__name__})")
            continue
        if group is None:
            report.append(f"{title}: kanalda izohlar yo'q")
            continue
        if getattr(group, "left", False) and fcfg.get("join_discussion", True):
            try:
                await client(JoinChannelRequest(group))
            except Exception as e:  # noqa: BLE001
                report.append(f"{title}: izohlar guruhiga qo'shilib bo'lmadi ({type(e).__name__})")
                continue
        src_id, group_peer_id = utils.get_peer_id(src), utils.get_peer_id(group)

        async def on_comment(event, src_id=src_id, group=group, group_peer_id=group_peer_id, title=title, src=src):
            m = event.message
            if getattr(m, "fwd_from", None) and getattr(m.fwd_from, "channel_post", None):
                return  # bu kanal postining guruhdagi avtomatik nusxasi, izoh emas
            rt = getattr(m, "reply_to", None)
            if rt is None:
                return  # guruhdagi oddiy suhbat, post ostidagi izoh emas
            if not comment_allowed(m, src.id, group.id, comments_from):
                return
            top = getattr(rt, "reply_to_top_id", None) or rt.reply_to_msg_id
            key = (group_peer_id, top)
            if key not in top_cache:
                head = await client.get_messages(group, ids=top)
                fwd = getattr(head, "fwd_from", None) if head else None
                top_cache[key] = getattr(fwd, "channel_post", None) if fwd else None
            post_id = top_cache[key]
            dest_post = store.get(src_id, post_id) if post_id else None
            if dest_post is None:
                return  # post nusxalanmagan (masalan reklama yoki eski post): izohi ham kerak emas
            async with lock:
                await copy_message(client, destination, m, group_peer_id, f"{title} izohi", store,
                                   chat_protected=bool(getattr(group, "noforwards", False)),
                                   block_ads=bool(fcfg.get("block_ads", True)),
                                   comment_to=dest_post, thread_destination=dest_group)

        client.add_event_handler(on_comment, events.NewMessage(chats=group))
        report.append(f"{title}: izohlar ko'chiriladi ({'hammasi' if comments_from == 'all' else 'faqat admin izohlari'})")
    return report
