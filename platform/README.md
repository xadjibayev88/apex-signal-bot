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
| `TRADING_MODE` | `demo` (Docker'da standart) = Binance'ga hech qanday real buyurtma ketmaydi, boshqa sozlama yoqilgan bo'lsa ham. `live` = qulf ochiladi |
| `MANUAL_ORDERS_ENABLED` | `1` = ilovadan PIN bilan pozitsiya ochish, yopish va TP/SL o'zgartirish |
| `LIVE_ACCESS` | `owner` = real savdo faqat egasining (admin hisobi yoki `ADMIN_TELEGRAM_IDS`) o'z Binance hisobida |
| `LIVE_COUNTRIES` | real savdo ochiq mamlakatlar (`DE,FR`), yurist tasdiqlagach to'ldiriladi. Bo'sh = hech kimga |
| `BLOCKED_COUNTRIES` | qo'shimcha taqiqlangan mamlakatlar |
| `WALLET_DEPOSITS_ENABLED` | `0` = umumiy hisobni to'ldirish yopiq (yechish doim ochiq). Standart `1` |
| `BACKUP_KEY`, `BACKUP_CHAT_ID` | kunlik shifrlangan zaxira nusxa (`python -m app.backup key` kalit yaratadi) |
| `ERROR_ALERTS` | `0` = xatolar admin Telegram'iga yuborilmaydi |
| `LEGAL_APPROVED` | `1` = huquqiy sahifalardan «Draft» belgisi olinadi (faqat yurist tasdiqlagach) |
| `BOT_DEFAULT_LANG` | bot tili aniqlanmaganda: `en` (standart), `uz`, `ru` |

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

## Avto-signal (`app/autosig/`)
Ilova o'zi signal beradi, o'zi yopadi va natijani Telegram kanalga ham yozadi:
- **Signal topish**: har daqiqada Binance Futures yopilgan shamlari (standart 15m) tekshiriladi. LONG: narx EMA200 dan
  yuqori, EMA50 > EMA200, RSI pastdan 50 ni kesib o'tdi. SHORT — ko'zgu. Stop = 1.5 × ATR, targetlar 1R / 2R / 3R
  (joriy narxga bog'lanadi). Signal oddiy admin signali kabi e'lon qilinadi: barcha faol botlarda ochiladi.
- **Yopish**: mavjud dvigatel har 5 soniyada TP/SL ni kuzatadi (TP1 dan keyin stop zararsizga). 48 soatda yopilmasa
  bozor narxida yopiladi. Bitta juftlikda ochiq signal bo'lsa yoki oxirgi 2 soatda signal bo'lgan bo'lsa yangisi chiqmaydi.
- **Telegram kanal**: yangi signal (Apex formatida), har TP (signal xabariga javob), yopilish natijasi va har kuni
  21:00 (Toshkent) kunlik hisobot, yakshanba haftalik ham. Premium signalning darajalari kanalda yashiriladi.
  Admin qo'lda e'lon qilgan signallar ham kanalga chiqadi (`TELEGRAM_POST_MANUAL=0` bilan o'chiriladi).
- **Ilovada**: `/signals` sahifasida kun / hafta / oy / hammasi statistikasi, JSON: `GET /api/signals/stats`.

| O'zgaruvchi | Ma'nosi | Standart |
|---|---|---|
| `AUTOSIG_ENABLED` | `1` = avto-signal yoqilgan | `0` |
| `LOGIN_BOT_TOKEN`, `TELEGRAM_CHANNEL` | kanalga ilova boti yozadi, bo'lmasa `TELEGRAM_BOT_TOKEN` (bot kanalda admin bo'lsin, tekshirish: `/health/telegram`; `@kanal` yoki `-100…`) | — |
| `APP_URL` | kanal xabarlaridagi ilova havolasi | — |
| `AUTOSIG_SYMBOLS` | vergul bilan juftliklar | BTC, ETH, SOL, BNB, XRP, DOGE, TON, LINK, AVAX, SUI |
| `AUTOSIG_TIMEFRAME` | `5m` `15m` `30m` `1h` `2h` `4h` | `15m` |
| `AUTOSIG_MAX_OPEN` | bir vaqtda ochiq avto-signallar | 5 |
| `AUTOSIG_LEVERAGE` | signal yelkasi (natija % shu bilan hisoblanadi) | 20 |
| `AUTOSIG_STOP_MARGIN` | qat'iy stop: marjaning ulushi (20x da 0.5 → narxdan 2.5%); 0 = ATR stopi | 0.5 |
| `AUTOSIG_PREMIUM` | `1` = avto-signallar Premium | `0` |
| `AUTOSIG_COOLDOWN_MINUTES`, `AUTOSIG_MAX_HOURS`, `AUTOSIG_REPORT_HOUR` | | 120, 48, 21 |
| `AUTOSIG_ATR_MULT`, `AUTOSIG_TP_R`, `AUTOSIG_RSI_LEVEL`, `AUTOSIG_EMA_FAST`, `AUTOSIG_EMA_SLOW` | strategiya | 1.5, `1,1.5,2`, 50, 50, 200 |

Strategiya oddiy va ochiq, foyda kafolati yo'q. Avval `AUTOSIG_PREMIUM=0` va test kanal bilan bir-ikki hafta kuzating.
