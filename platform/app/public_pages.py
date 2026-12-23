"""Ochiq sahifalar (xalqaro beta, 2026-12-23): /welcome — tanishtiruv, /legal/<hujjat> — huquqiy qoralamalar, /open — ilovani ochish.

Huquqiy matnlar app/legal/*.md da: yurist shu fayllarni tahrirlaydi. LEGAL_APPROVED=1 qo'yilmaguncha «DRAFT» belgisi turadi.
"""
from __future__ import annotations

import html
import os
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from . import auth as au

router = APIRouter()
BASE = Path(__file__).parent
DOCS = {"privacy": "Privacy Policy", "terms": "Terms of Use", "risk": "Risk Disclosure"}
LANGS = ("en", "uz", "ru")
CACHE = {"Cache-Control": "public, max-age=300"}

T = {
    "en": {
        "title": "ApexTrader: crypto futures signals in Telegram", "desc": "Crypto futures signals with entry, take profit and stop loss, inside Telegram. Practise on a $100 virtual account.",
        "beta": "International beta", "h1": "Crypto futures signals, inside Telegram",
        "lead": "See the entry, targets and stop for every signal. Try it on a $100 virtual account before you think about real money.",
        "open": "Open in Telegram", "help": "Contact support", "risk": "Futures trading is high risk. You can lose your whole position. Signals are not financial advice.",
        "video": "Screen recording of the app with sample data", "h_sig": "What each signal tells you",
        "sig": [("Entry", "The market price when the signal was published."), ("Take profit", "The price levels where part of the position is closed."),
                ("Stop loss", "The level where the idea is wrong and the position closes."), ("Result", "Closed signals are listed with their result, losing ones too.")],
        "h_mode": "Virtual and real are kept apart", "virtual": "Virtual account", "real": "Real trading",
        "mode": [("Money", "$100 of virtual funds. No value, cannot be withdrawn.", "Your own exchange balance."),
                 ("Orders", "Never sent to an exchange.", "Off during the beta."),
                 ("Prices", "Real market prices. Funding and slippage are left out.", "Actual exchange fills and fees."),
                 ("Who can use it", "Everyone aged 18 or over who opens the app.", "Only countries approved after legal review.")],
        "h_sup": "Questions?", "sup": "Write to the bot and the reply arrives in the same chat.",
        "legal": "Legal", "docs": {"privacy": "Privacy", "terms": "Terms", "risk": "Risk disclosure"}, "foot": "Not affiliated with Telegram or Binance."},
    "uz": {
        "title": "ApexTrader: Telegram ichida kripto futures signallari", "desc": "Kirish, take profit va stop loss ko'rsatilgan kripto futures signallari Telegram ichida. $100 virtual hisobda mashq qiling.",
        "beta": "Xalqaro beta", "h1": "Kripto futures signallari Telegram ichida",
        "lead": "Har signalda kirish narxi, targetlar va stop ko'rinadi. Haqiqiy pul haqida o'ylashdan oldin $100 virtual hisobda sinab ko'ring.",
        "open": "Telegram'da ochish", "help": "Yordamga yozish", "risk": "Futures savdosi yuqori xavfli: pozitsiyaga qo'yilgan pulning hammasini yo'qotish mumkin. Signallar moliyaviy maslahat emas.",
        "video": "Ilovaning namuna ma'lumotlar bilan ekran yozuvi", "h_sig": "Har signalda nima bor",
        "sig": [("Kirish", "Signal e'lon qilingan paytdagi bozor narxi."), ("Take profit", "Pozitsiyaning bir qismi yopiladigan narxlar."),
                ("Stop loss", "Fikr xato chiqqanda pozitsiya yopiladigan narx."), ("Natija", "Yopilgan signallar natijasi bilan ko'rsatiladi, zararlari ham.")],
        "h_mode": "Virtual va haqiqiy savdo alohida", "virtual": "Virtual hisob", "real": "Haqiqiy savdo",
        "mode": [("Pul", "$100 virtual mablag'. Qiymati yo'q, yechib bo'lmaydi.", "Birjadagi o'z balansingiz."),
                 ("Buyurtmalar", "Birjaga hech qachon yuborilmaydi.", "Beta davrida o'chiq."),
                 ("Narxlar", "Haqiqiy bozor narxi. Funding va narx sirpanishi hisobga olinmaydi.", "Birjadagi haqiqiy bajarilish va komissiya."),
                 ("Kimga ochiq", "Ilovani ochgan 18 yoshdan kattalarga.", "Faqat yurist tasdiqlagan mamlakatlarga.")],
        "h_sup": "Savolingiz bormi?", "sup": "Botga yozing, javob shu chatga keladi.",
        "legal": "Huquqiy hujjatlar", "docs": {"privacy": "Maxfiylik", "terms": "Shartlar", "risk": "Xavflar haqida"}, "foot": "Telegram va Binance bilan bog'liq emas."},
    "ru": {
        "title": "ApexTrader: сигналы по криптофьючерсам в Telegram", "desc": "Сигналы по криптофьючерсам со входом, take profit и stop loss внутри Telegram. Практика на виртуальном счёте $100.",
        "beta": "Международная бета-версия", "h1": "Сигналы по криптофьючерсам внутри Telegram",
        "lead": "В каждом сигнале видны вход, цели и стоп. Попробуйте на виртуальном счёте $100, прежде чем думать о реальных деньгах.",
        "open": "Открыть в Telegram", "help": "Написать в поддержку", "risk": "Торговля фьючерсами связана с высоким риском: можно потерять всю позицию. Сигналы не являются финансовой рекомендацией.",
        "video": "Запись экрана приложения с примерами данных", "h_sig": "Что есть в каждом сигнале",
        "sig": [("Вход", "Рыночная цена в момент публикации сигнала."), ("Take profit", "Уровни, на которых закрывается часть позиции."),
                ("Stop loss", "Уровень, на котором идея неверна и позиция закрывается."), ("Результат", "Закрытые сигналы показаны с результатом, включая убыточные.")],
        "h_mode": "Виртуальная и реальная торговля разделены", "virtual": "Виртуальный счёт", "real": "Реальная торговля",
        "mode": [("Деньги", "$100 виртуальных средств. Не имеют ценности, вывести нельзя.", "Ваш собственный баланс на бирже."),
                 ("Ордера", "Никогда не отправляются на биржу.", "Выключена на время бета-версии."),
                 ("Цены", "Реальные рыночные цены. Фандинг и проскальзывание не учитываются.", "Фактическое исполнение и комиссии биржи."),
                 ("Кому доступно", "Всем от 18 лет, кто открыл приложение.", "Только странам, одобренным после юридической проверки.")],
        "h_sup": "Есть вопросы?", "sup": "Напишите боту, ответ придёт в тот же чат.",
        "legal": "Документы", "docs": {"privacy": "Конфиденциальность", "terms": "Условия", "risk": "О рисках"}, "foot": "Не связано с Telegram и Binance."},
}


def approved() -> bool:
    return os.environ.get("LEGAL_APPROVED", "0") == "1"


def support_url() -> str:
    return f"https://t.me/{au.BOT_USERNAME}?start=support" if au.BOT_USERNAME else "#support"


def markdown(text: str) -> str:
    """Hujjatlarga yetadigan kichik qism: sarlavha, ro'yxat, paragraf. HTML doim ekranlanadi."""
    out, items = [], []

    def flush():
        if items:
            out.append("<ul>" + "".join(f"<li>{x}</li>" for x in items) + "</ul>")
            items.clear()
    for line in text.splitlines():
        s = re.sub(r"\[([A-Z][^\]]{2,})\]", r'<mark>[\1]</mark>', html.escape(line.strip(), quote=False))
        if s.startswith("- "):
            items.append(s[2:])
            continue
        flush()
        if s.startswith("## "):
            out.append(f"<h2>{s[3:]}</h2>")
        elif s.startswith("# "):
            out.append(f"<h1>{s[2:]}</h1>")
        elif s:
            out.append(f"<p>{s}</p>")
    flush()
    return "\n".join(out)


def _render(request: Request, name: str, **ctx) -> HTMLResponse:
    from .main import templates
    resp = templates.TemplateResponse(request, name, {"docs": DOCS, "support": support_url(), "approved": approved(), **ctx}, headers=CACHE)
    return resp


@router.get("/welcome", response_class=HTMLResponse)
def welcome(request: Request, lang: str = "en"):
    lang = lang if lang in LANGS else "en"
    base = au.PUBLIC_URL or str(request.base_url).rstrip("/")
    video = (BASE / "static" / "launch" / "demo.mp4").is_file()
    return _render(request, "welcome.html", t=T[lang], lang=lang, langs=LANGS, base=base, video=video)


@router.get("/open")
def open_app(page: str = ""):
    """Qisqa havola: ilova Telegram'da ochiladi. Bot sozlanmagan bo'lsa — veb ilova."""
    to = au.launch_url(page) if au.BOT_USERNAME else "/" + (f"#/{page}" if page in au.START_PAGES else "")
    return RedirectResponse(to, status_code=302, headers={"Cache-Control": "no-store"})


@router.get("/legal/{doc}", response_class=HTMLResponse)
def legal(request: Request, doc: str):
    if doc not in DOCS:
        raise HTTPException(404)
    body = markdown((BASE / "legal" / f"{doc}.md").read_text(encoding="utf-8"))
    return _render(request, "legal.html", doc=doc, title=DOCS[doc], body=body)
