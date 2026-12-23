"""Bot xabarlarining tili (xalqaro beta, 2026-12-23): standart inglizcha, o'zbekcha va ruscha saqlangan.

Matnlar kodda o'zbekcha qoladi; yuborishdan oldin qatorma-qator tarjima qilinadi: avval shu fayldagi PHRASES, keyin ilovaning
lug'ati (web/src/i18n/locales). Tarjimasi yo'q qator o'zbekcha ketadi — xabar hech qachon yo'qolmaydi.
"""
from __future__ import annotations

import functools
import json
import os
import re
from pathlib import Path

HERE = Path(__file__).parent
DIRS = (HERE / "locales", HERE.parent / "web" / "src" / "i18n" / "locales")
CYR = {"ru", "be", "kk", "ky"}


def default() -> str:
    return os.environ.get("BOT_DEFAULT_LANG", "en")


def norm(code: str | None) -> str:
    c = (code or "").lower().split("-")[0]
    return "uz" if c == "uz" else "ru" if c in CYR else "en" if c else default()


P = {
    "📲 Ilovani ochish": ("📲 Open the app", "📲 Открыть приложение"),
    "🚀 Ilovani ochish": ("🚀 Open the app", "🚀 Открыть приложение"),
    "📲 Ochish": ("📲 Open", "📲 Открыть"),
    "📲 Ilova": ("📲 Open", "📲 Открыть"),
    "📡 Signallar": ("📡 Signals", "📡 Сигналы"),
    "💰 Balans": ("💰 Balance", "💰 Баланс"),
    "📊 Natijalar": ("📊 Results", "📊 Результаты"),
    "👑 Premium": ("👑 Premium", "👑 Premium"),
    "👤 Profil": ("👤 Profile", "👤 Профиль"),
    "⚙️ Sozlamalar": ("⚙️ Settings", "⚙️ Настройки"),
    "💬 Aloqa": ("💬 Support", "💬 Поддержка"),
    "📈 Dashboard": ("📈 Dashboard", "📈 Dashboard"),
    "📡 Signalni ilovada ko'rish": ("📡 View the signal in the app", "📡 Открыть сигнал в приложении"),
    "Menyudan tanlang": ("Choose from the menu", "Выберите в меню"),
    "👋 Salom, {0}!": ("👋 Hello, {0}!", "👋 Здравствуйте, {0}!"),
    "⛰ ApexTrader — kripto futures signallari.": ("⛰ ApexTrader: crypto futures signals.", "⛰ ApexTrader: сигналы по криптофьючерсам."),
    "📲 Ilova Telegram ichida ochiladi — pastdagi menyudan tanlang:": ("📲 The app opens inside Telegram. Choose from the menu below:", "📲 Приложение открывается в Telegram. Выберите в меню ниже:"),
    "📡 Signallar · 💰 Balans · 📊 Natijalar · 👑 Premium": ("📡 Signals · 💰 Balance · 📊 Results · 👑 Premium", "📡 Сигналы · 💰 Баланс · 📊 Результаты · 👑 Premium"),
    "⚠️ Moliyaviy maslahat emas.": ("⚠️ Not financial advice.", "⚠️ Не является финансовой рекомендацией."),
    "✉️ Savolingizni shu yerga yozing — matn yoki rasm (chek, skrinshot).": ("✉️ Write your question here: text or an image (receipt, screenshot).", "✉️ Напишите свой вопрос здесь: текст или изображение (чек, скриншот)."),
    "Xabaringiz adminga boradi, javob shu botga keladi.": ("Your message goes to the admin and the reply arrives in this bot.", "Сообщение получит администратор, ответ придёт в этот бот."),
    "✅ Xabaringiz adminga yuborildi. Javob shu botga keladi.": ("✅ Your message was sent to the admin. The reply will arrive in this bot.", "✅ Сообщение отправлено администратору. Ответ придёт в этот бот."),
    "⚠️ Hozir admin ulanmagan. Birozdan keyin qayta yozing.": ("⚠️ No admin is connected right now. Please write again later.", "⚠️ Сейчас администратор не подключён. Напишите немного позже."),
    "✉️ Admin javobi:": ("✉️ Reply from the admin:", "✉️ Ответ администратора:"),
    "⏱ Kirish havolasi eskirgan. Saytda qaytadan «Telegram orqali kirish» ni bosing.": ("⏱ This sign-in link has expired. Press “Sign in with Telegram” on the site again.", "⏱ Ссылка для входа устарела. Нажмите «Войти через Telegram» на сайте ещё раз."),
    "🔐 ApexTrader hisobiga kirishni tasdiqlaysizmi?": ("🔐 Confirm signing in to ApexTrader?", "🔐 Подтвердить вход в ApexTrader?"),
    "Faqat hozir o'zingiz «Kirish» ni bosgan bo'lsangiz tasdiqlang. Havolani sizga birov yuborgan bo'lsa, tugmani bosmang: u hisobingizga kirib oladi.": ("Only confirm if you just pressed “Sign in” yourself. If someone sent you this link, do not press the button: they would get into your account.",
                                                        "Подтверждайте, только если вы сами нажали «Войти». Если ссылку вам прислали, не нажимайте кнопку: отправитель получит доступ к вашему аккаунту."),
    "✅ Tasdiqlash va kirish": ("✅ Confirm and sign in", "✅ Подтвердить и войти"),
    "✅ Tasdiqlandi. Saytga qayting, kirish avtomatik bo'ladi.": ("✅ Confirmed. Go back to the site, you will be signed in automatically.", "✅ Подтверждено. Вернитесь на сайт, вход произойдёт автоматически."),
    "Tasdiqlandi ✅": ("Confirmed ✅", "Подтверждено ✅"), "Havola eskirgan": ("The link has expired", "Ссылка устарела"),
    "Faol va yopilgan signallar, grafik va TP/SL.": ("Open and closed signals, charts, TP and SL.", "Открытые и закрытые сигналы, графики, TP и SL."),
    "Balans, to'ldirish va yechib olish.": ("Balance, deposits and withdrawals.", "Баланс, пополнение и вывод."),
    "Signallar natijalari va foyda statistikasi.": ("Signal results and statistics.", "Результаты сигналов и статистика."),
    "Barcha signallar va avto-savdo.": ("All signals and auto-trading.", "Все сигналы и автоторговля."),
    "Hisob, xavfsizlik va sozlamalar.": ("Account, security and settings.", "Аккаунт, безопасность и настройки."),
    "🔔 Signal xabarnomalari yoqildi.": ("🔔 Signal notifications are on.", "🔔 Уведомления о сигналах включены."),
    "🔕 Signal xabarnomalari o'chirildi. Qayta yoqish: /start_signals": ("🔕 Signal notifications are off. Turn on again: /start_signals", "🔕 Уведомления о сигналах выключены. Включить снова: /start_signals"),
    "🔔 Signal xabarlari: yoqilgan ✅": ("🔔 Signal messages: on ✅", "🔔 Сообщения о сигналах: включены ✅"),
    "🔔 Signal xabarlari: o‘chirilgan ⛔️": ("🔔 Signal messages: off ⛔️", "🔔 Сообщения о сигналах: выключены ⛔️"),
    "🔕 Xabarlarni o‘chirish": ("🔕 Turn messages off", "🔕 Выключить сообщения"), "🔔 Xabarlarni yoqish": ("🔔 Turn messages on", "🔔 Включить сообщения"),
    "🔔 Yoqildi": ("🔔 On", "🔔 Включено"), "🔕 O'chirildi": ("🔕 Off", "🔕 Выключено"),
    "Avval ilovaga Telegram orqali kiring": ("Open the app from Telegram first", "Сначала войдите в приложение через Telegram"),
    "Ilovaga hali Telegram orqali kirmagansiz. «📲 Ilovani ochish» ni bosing — hisob avtomatik ochiladi.": ("You have not opened the app from Telegram yet. Press “📲 Open the app” and your account is created automatically.", "Вы ещё не открывали приложение через Telegram. Нажмите «📲 Открыть приложение», аккаунт создастся автоматически."),
    "Faqat admin uchun": ("Admins only", "Только для администратора"), "Bu bo‘lim faqat admin uchun.": ("This section is for admins only.", "Этот раздел только для администратора."),
    # signal va narx xabarlari
    "❇️Kirish nuqtasi : {0}": ("❇️Entry: {0}", "❇️Вход: {0}"), "✅Take Profit:": ("✅Take Profit:", "✅Take Profit:"),
    "⭐ Premium signal: kirish, TP va SL ilovada obunachilarga ochiq.": ("⭐ Premium signal: entry, TP and SL are open to subscribers in the app.", "⭐ Premium-сигнал: вход, TP и SL доступны подписчикам в приложении."),
    "🔕 O'chirish: /stop": ("🔕 Turn off: /stop", "🔕 Отключить: /stop"),
    "🔔 Narx ogohlantirishi": ("🔔 Price alert", "🔔 Ценовое оповещение"),
    "📈 {0} dan yuqoriga chiqdi": ("📈 {0} crossed upwards", "📈 {0}: цена поднялась выше"), "📉 {0} dan pastga tushdi": ("📉 {0} crossed downwards", "📉 {0}: цена опустилась ниже"),
    "Hozirgi narx: {0}": ("Current price: {0}", "Текущая цена: {0}"),
    # to'lov, balans, PIN
    "⭐ To'lovingiz tasdiqlandi! Premium yoqildi.": ("⭐ Your payment is confirmed. Premium is on.", "⭐ Платёж подтверждён. Premium включён."),
    "❌ To'lov cheki tasdiqlanmadi. Savol bo'lsa — shu botga yozing": ("❌ The payment receipt was not confirmed. If you have a question, write to this bot.", "❌ Чек не подтверждён. Если есть вопрос, напишите в этот бот."),
    "✅ Balansingiz {0} ga to'ldirildi. Balans: {1}. Premium va avto-savdo faol.": ("✅ {0} was added to your balance. Balance: {1}. Premium and auto-trading are active.", "✅ Баланс пополнен на {0}. Баланс: {1}. Premium и автоторговля активны."),
    "✅ {0} yechib olindi va o'tkazildi. Balans: {1}.": ("✅ {0} was withdrawn and sent. Balance: {1}.", "✅ {0} выведено и отправлено. Баланс: {1}."),
    "❌ To'ldirish cheki tasdiqlanmadi. Savol bo'lsa — shu botga yozing": ("❌ The deposit receipt was not confirmed. If you have a question, write to this bot.", "❌ Чек пополнения не подтверждён. Если есть вопрос, напишите в этот бот."),
    "❌ Yechib olish so'rovi rad etildi. Savol bo'lsa — shu botga yozing": ("❌ The withdrawal request was declined. If you have a question, write to this bot.", "❌ Запрос на вывод отклонён. Если есть вопрос, напишите в этот бот."),
    "ApexTrader: PIN'ni tiklash kodi — {0}": ("ApexTrader: your PIN reset code is {0}", "ApexTrader: код сброса PIN: {0}"),
    "10 daqiqa amal qiladi. Kodni hech kimga bermang. Buni siz so'ramagan bo'lsangiz, ilovadagi faol kirishlarni tekshiring.": ("Valid for 10 minutes. Do not share it with anyone. If you did not request it, check the active sessions in the app.", "Действует 10 минут. Никому его не сообщайте. Если вы его не запрашивали, проверьте активные сеансы в приложении."),
}
MENU_KEYS = ("🚀 Ilovani ochish", "📡 Signallar", "💰 Balans", "📊 Natijalar", "👑 Premium", "⚙️ Sozlamalar", "💬 Aloqa", "📈 Dashboard")
_BACK = {out: uz for uz in MENU_KEYS for out in P[uz]}


def menu_source(text: str) -> str:
    """Foydalanuvchi bosgan tarjima qilingan menyu tugmasi → koddagi o'zbekcha matn."""
    return _BACK.get(text.strip(), text)


@functools.lru_cache(maxsize=8)
def _tables(lang: str) -> tuple[dict, list]:
    own = {k: v[0 if lang == "en" else 1] for k, v in P.items()}
    app: dict = {}
    for d in DIRS:
        f = d / f"{lang}.json"
        if f.is_file():
            app = json.loads(f.read_text(encoding="utf-8"))
            break
    exact, pats = {}, []
    for rank, src in enumerate((own, app)):
        for k, out in src.items():
            k = " ".join(k.split())
            if not out:
                continue
            if "{0}" not in k:
                exact.setdefault(k, out)
                continue
            parts = re.split(r"\{(\d+)\}", k)
            anchor = max((p.strip() for p in parts[::2]), key=len)
            if len(anchor) < 4:
                continue
            rx = "".join(re.escape(p) if i % 2 == 0 else f"(?P<g{p}>.*?)" for i, p in enumerate(parts))
            try:
                pats.append((rank, -len(anchor), anchor, re.compile(f"^{rx}$", re.S), out))
            except re.error:            # bir xil {0} ikki marta
                continue
    pats.sort(key=lambda x: x[:2])
    return exact, pats


def _line(line: str, lang: str, depth: int = 0) -> str:
    core = " ".join(line.split())
    if not re.search(r"[^\W\d_]", core):
        return line
    exact, pats = _tables(lang)
    if core in exact:
        return exact[core]
    for _, _, anchor, rx, out in pats:
        m = anchor in core and rx.match(core)
        if m:
            g = m.groupdict()
            return re.sub(r"\{(\d+)\}", lambda x: _line(g.get("g" + x[1]) or "", lang, depth + 1) if depth < 2 else g.get("g" + x[1]) or "", out)
    m = re.match(r"^([^\w\s]+(?:\s+[A-Z0-9]{2,15}:)?\s+)(.+)$", core)        # «⏸ BTC: matn» — belgi va tanga nomi tarjima qilinmaydi
    return m[1] + _line(m[2], lang, depth + 1) if m and depth < 2 else line


def tr(text: str, lang: str) -> str:
    return text if lang == "uz" or not text else "\n".join(_line(x, lang) for x in text.split("\n"))


def keyboard(kb, lang: str):
    """Tugma matnlari tarjima qilinadi; Mini App manziliga til qo'shiladi (ilova shu tilda ochiladi)."""
    if lang == "uz" or not isinstance(kb, (dict, list)):
        return kb
    if isinstance(kb, list):
        return [keyboard(x, lang) for x in kb]
    return {k: tr(v, lang) if k in ("text", "input_field_placeholder") and isinstance(v, str) else keyboard(v, lang) for k, v in kb.items()}


def params(p: dict, lang: str) -> dict:
    if lang == "uz":
        return p
    return {k: tr(v, lang) if k in ("text", "caption") and isinstance(v, str) else keyboard(v, lang) if k == "reply_markup" else v
            for k, v in p.items()}
