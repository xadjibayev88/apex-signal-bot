# Apex Trade — signal va bot platformasi (Railway)

3Commas / Pionex uslubidagi veb ilova: foydalanuvchilar ro'yxatdan o'tadi, virtual (paper) yoki o'z Binance
Futures hisobi bilan savdo qiladi, admin e'lon qilgan signallarni o'z signal-botlari orqali avtomatik ochadi.

## Imkoniyatlar
- Ro'yxatdan o'tish / kirish. **Birinchi ro'yxatdan o'tgan hisob admin** bo'ladi (yoki `ADMIN_EMAILS`).
- Har bir foydalanuvchiga 10 000 USDT virtual balans. Paper rejimda birjaga hech narsa yuborilmaydi.
- Qo'lda savdo: juftlik, LONG/SHORT, marja, yelka, majburiy stop, 1–4 target (50/30/20 bo'linadi, TP1 dan keyin zararsiz).
- Signal-botlar: hajm % balansdan, yelka, max pozitsiya, kunlik zarar limiti.
- Admin signal e'lon qiladi → barcha faol botlarda ochiladi; signal natijasi ochiq jadvalda yuritiladi.
- Binance API kalitlari Fernet bilan shifrlanadi; **pul yechish ruxsati bor kalit rad etiladi**.
- Dvigatel har 5 soniyada narxlarni tekshiradi (stop, targetlar, likvidatsiya).

## Real savdo
Standart holatda **o'chiq**. Yoqish: Railway'da `LIVE_TRADING_ENABLED=1`. Avval testnet kalit bilan sinang.
Boshqa odamlar pulini boshqarish yoki pullik signal sotish litsenziya talab qilishi mumkin — yurist bilan maslahatlashing.

## Muhit o'zgaruvchilari
| Nomi | Ma'nosi |
|---|---|
| `DATABASE_URL` | Postgres (Railway avtomatik beradi) |
| `SECRET_KEY` | sessiya kaliti |
| `ENCRYPTION_KEY` | API kalitlarni shifrlash (Fernet). **Yo'qotilsa ulangan kalitlar ochilmaydi** |
| `ADMIN_EMAILS` | vergul bilan admin emaillar (ixtiyoriy) |
| `LIVE_TRADING_ENABLED` | `1` = real savdo yoqilgan |
| `MAX_LEVERAGE` | standart 20 |

Server Binance ruxsat beradigan regionda bo'lishi kerak (AQSh IP'lari 451 qaytaradi). Tekshirish: `/health/binance`.

## Lokal
```
pip install -r requirements.txt
uvicorn app.main:app --reload
python -m pytest tests
```

## Brend (`brand/`)
- `logo.svg`, `app-icon-1024.png`, `logo-sheet.png` — logotip: "A" harfi = o'sayotgan bozor + cho'qqidagi signal nuqtasi.
- `banner-wide.png` (1600×900 @2x) va `banner-story.png` (1080×1920 @2x) — `banner.html?f=wide|story` dan Playwright bilan chiqariladi.
  Kompozitsiya prompt-motion kutubxonasidagi #49 "Sahi trading terminal reveal" g'oyasidan olingan.
- Tanga belgilari: `app/static/coins/` — web3icons (MIT) va cryptocurrency-icons (CC0); topilmaganlariga harfli gradient doira.

## Premium obuna va to'lovlar (`app/billing.py`)
Tariflar: 1 oy $19, 3 oy $49, 1 yil $149 (`PRICE_USD_MONTH|QUARTER|YEAR` bilan o'zgartiriladi). Payme/Click/Paynet so'mda: `USD_RATE` (standart 12 800).
Signallar: bepul va ★ Premium (admin e'lon qilishda belgilaydi). Premium signal obunasizlarga yopiq, yopilgach natijasi ochiladi.
Virtual (paper) savdo o'chirilgan; faqat `PAPER_TRADING=1` bilan yoqiladi.

Har bir usul faqat kalitlari bo'lsa ko'rinadi:
| Usul | Muhit o'zgaruvchilari | Endpoint (provayder kabinetida kiritiladi) |
|---|---|---|
| Payme | `PAYME_MERCHANT_ID`, `PAYME_KEY` (`PAYME_TEST=1` sinov) | `POST /api/billing/payme` |
| Click | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` | `POST /api/billing/click/prepare`, `/complete` |
| Paynet | `PAYNET_SERVICE_ID`, `PAYNET_USERNAME`, `PAYNET_PASSWORD`, ixtiyoriy `PAYNET_MERCHANT_ID` (ilova havolasi), `PAYNET_FIELD` (standart `order_id`) | `POST /uws` (yoki `/api/billing/paynet`), faqat Paynet IP'laridan |
| Uzcard/Humo | `PAY_CARD_NUMBER`, `PAY_CARD_OWNER`, `PAY_CARD_BANK` | chek + admin tasdig'i (`/admin`) |
| Visa (dollar) | `PAY_VISA_NUMBER`, `PAY_VISA_OWNER`, `PAY_VISA_BANK` | chek + admin tasdig'i, summa $ da |
| Visa (so'm) | `PAY_VISAUZS_NUMBER`, `PAY_VISAUZS_OWNER`, `PAY_VISAUZS_BANK` | chek + admin tasdig'i, summa so'mda |
Yangi chek haqida adminga Telegram xabari: `ADMIN_BOT_TOKEN`, `ADMIN_CHAT_ID`.
