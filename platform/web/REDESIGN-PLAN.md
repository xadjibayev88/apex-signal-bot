> **Eskirgan reja.** 2026-12-26 dan ilova «Aurora Shisha» ko'rinishida: qoidalar repodagi `CLAUDE.md` da, uslublar `src/ui/` da, rasmlar qanday yasalgani `tools/shisha/README.md` da. Quyidagi matn tarix uchun turibdi.

# Apexory — «Aurora Obsidian» to'liq qayta dizayn rejasi

Sana: 2026-12-22 · Tarmoq: `feature/aurora-mobile-redesign` · Serverga avtomatik chiqarilmaydi.

## 0. Nega siz hali ham eski ilovani ko'ryapsiz

Telefoningizdagi skrinshot **kunduzgi (oq) rejimda**. Ilova tanlangan rejimni telefonda eslab qoladi, oldingi ikki
yangilanish esa faqat tungi rejimga yozilgan edi. Shuning uchun sizda hamma narsa eskicha qoldi: oq kartalar, katta
profil kartasi, eski pastki menyu.

Yechim: ilovada bitta mavzu qoladi — **Aurora Obsidian**. Kunduzgi rejim va «Ko'rinish» almashtirgichi olib tashlanadi.
Telefonda saqlangan «oq» tanlov e'tiborga olinmaydi.

Ikkinchi sabab: eski ~7000 qator CSS va eski ekran tuzilmasi joyida qolgan edi. Bu safar asosiy ekranlar **yangi
komponentlar** bilan noldan yoziladi. Ular eski klasslarni ishlatmaydi, shuning uchun ostida eski maket qolmaydi.

## 1. Kod xaritasi (tekshirildi)

| Bo'lim | Fayl | Holati |
|---|---|---|
| Qobiq, yo'nalishlar (`#/signals` `#/wallet` `#/stats` `#/profile` `#/market` `#/premium`) | `App.tsx` | menyu almashtiriladi |
| Pastki menyu | `components/fx/Clay.tsx` → `RailNav` | **yangi `nx/Dock.tsx` bilan almashtiriladi** |
| Bosh sahifa | `components/Dashboard.tsx` + `screens/Signals.tsx` | **noldan** |
| Binance futures | `Profile.tsx → BinanceCard`, `KeySheet` | **noldan, bosh sahifaga ko'chadi** |
| Avto-savdo | `Profile.tsx → AutoTrade` | **noldan: boshqaruv paneli** |
| Profil | `Profile.tsx`, `AccountCard.tsx` | **noldan** |
| AI yordamchi | `ApexAssistant.tsx` (hozir ekranga ulanmagan), server `/api/assistant/ask` | **yangi to'liq ekran** |
| Balans (ichki hamyon) | `Wallet.tsx` | yangi bosh blok (v2) + uslub |
| Natijalar | `Stats.tsx` | yangi bosh blok (v2) + uslub |
| Market | `Market.tsx` | uslub tizimi |
| Kirish / PIN / oynalar | `Auth.tsx`, `PinLock.tsx`, `.sheet` | uslub tizimi |
| Mavzu | `engine/theme.ts`, `index.html` | **faqat Obsidian** |

## 2. Dizayn tizimi (`src/nx/nx.css`)

- **Ranglar:**
  - Obsidian `#090B14`, Deep `#111627`;
  - Mint `#16D6B0`, Violet `#7557F6`, Cyan `#35D9FF`;
  - Soft White `#F4F5FC`, Muted `#929AAF`;
  - zarar uchun Coral `#FF7A93`.
- **Fon:** obsidian ustida bitta statik aurora tasmasi (12 KB rasm), juda sekin «nafas»; yengil rejimda harakatsiz.
- **Sirtlar, 3 qavat:**
  1. Fon.
  2. «Shisha» kartalar: to'q, yuqori qirrasi ingichka nur bilan, blur'siz — arzon Android uchun.
  3. Aurora kartalar: faqat asosiy raqamlar uchun, ichidan nur va gradient chegara bilan.
- **Shriftlar:**
  - raqam va sarlavhalar — Unbounded;
  - matn — Plus Jakarta Sans;
  - mikro-yorliqlar — monospace, BOSH HARF, keng oraliq.
- **Raqamlar:** katta, kasr qismi xira, `tabular-nums`.
- **Tugmalar:**
  - asosiy — o'qli gradient tabletka;
  - ikkinchi darajali — shisha;
  - xavfli — coral chegara.
- **Holat belgilari:** nuqta + monospace yorliq (FAOL / PAUZA / ULANMAGAN).

## 3. Navigatsiya — yangi «Dock»

- Pastda suzuvchi panel: **4 bo'lim nomi bilan** (Asosiy · Balans · Natijalar · Profil). O'rtada alohida ko'tarilgan
  **AI shar tugmasi**: u bo'lim emas, yordamchini ochadi.
- Faol bo'lim belgisi:
  - ikona ustida nur chizig'i;
  - nom oq rangda;
  - ko'rsatkich prujina bilan suriladi.
- Telegram xavfsiz zonasi (`safe-area-inset-bottom`) hisobga olinadi. Kontent pastdan dock balandligicha bo'sh joy
  oladi, tugmalarni yopmaydi.
- Bosilganda tebranish (Telegram 6.1+). Bosh sahifadan boshqa joyda Telegram «Orqaga» tugmasi ishlaydi.

## 4. Ekranlar

### 4.1 Asosiy (bosh sahifa) — yangi kompozitsiya
1. **Yuqori qator:** logotip, «Apexory», jonli holat nuqtasi, AI tugmasi.
2. **Futures kartasi** (aurora):
   - Equity katta raqamda;
   - ostida ikki ustun: Bo'sh mablag' · Ochiq PnL;
   - marja bandligi chizig'i (band / bo'sh), testnet/real belgisi.
   - Ulanmagan bo'lsa — «Binance'ni ulash» kartasi. Mehmon uchun — tanishtiruv kartasi va «Kirish».
3. **Avto-savdo boshqaruv paneli:**
   - katta holat halqasi (FAOL — mint nur, PAUZA — kulrang);
   - «Ishga tushirish / Pauza» tugmasi, har doim tasdiq bilan;
   - sozlamalar: har savdoga 2/5/10/20 %, bir vaqtda 1/2/3/5 pozitsiya;
   - yelka va stopdagi taxminiy yo'qotish;
   - kalitni o'chirish.
   - Premium bo'lmasa — qulf holati.
4. **Ochiq pozitsiyalar:** har biri alohida qator (tanga, yo'nalish, yelka, kirish → hozirgi narx, PnL).
5. **Signallar natijasi:** egri chiziq va hafta ko'rsatkichlari.
6. **Signallar ro'yxati:** Ochiq / Yopilgan.
7. **Market** havolasi.

### 4.2 Profil — noldan
- **Ixcham shaxs bloki:**
  - aurora halqali avatar (bosib almashtiriladi);
  - ism, kirish usuli (Telegram / Google / Email);
  - rol belgilari: Admin, Premium/Free, Telegram ulangan.
- **Hisob holati plitalari:** Tarif, Telegram xabarlari, Binance ulanishi (bosilsa bosh sahifadagi futures bo'limiga).
- **Sozlamalar guruhlari** (iOS uslubidagi guruhlangan ro'yxat):
  - Til;
  - Harakat;
  - Xavfsizlik (PIN, barmoq izi);
  - Telegram ulash;
  - Admin paneli (faqat admin);
  - Hisobdan chiqish.
- **Fikr formasi va aloqa.**

### 4.3 AI yordamchi «Apex AI» — yangi to'liq ekran
- Pastdan ochiladigan to'liq ekran:
  - yuqorida aurora shar — yordamchining ramzi; javob kutilayotganda u «nafas oladi»;
  - nomi va qisqa tavsifi.
- **Suhbat:** foydalanuvchi pufaklari o'ngda (gradient), Apex javoblari chapda (shisha).
- **Holatlar:**
  - kutish — uch nuqta;
  - xato — qayta urinish tugmasi;
  - server AI kaliti bo'lmasa — mavjud zaxira javob (bo'limni ochish taklifi);
  - kirmagan foydalanuvchi — kirish taklifi.
- **Tezkor savollar:** Bugungi signallar, Natijalarim, Risk kalkulyatori, Balansim — mavjud funksiyalar.
- Faqat mavjud `/api/assistant/ask` ishlatiladi. Soxta javob yoki yangi imkoniyat qo'shilmaydi. Suhbat qurilmada
  saqlanadi, «Tozalash» bilan o'chiriladi.

### 4.4 Balans, Natijalar, Market, Kirish, PIN, oynalar
Oldingi bosqichdagi yangi bosh bloklar qoladi. Barcha qolgan elementlar yagona tizimga o'tkaziladi:
- kartalar;
- segmentlar;
- maydonlar;
- ro'yxat qatorlari;
- pastki oynalar (sheet).

## 5. Harakat
- Har biri bir marta ishlaydi:
  - sahifa o'tishi (opacity + 12px);
  - bloklarning navbatma-navbat chiqishi;
  - egri chiziq chizilishi;
  - raqamlarning aylanishi;
  - dock ko'rsatkichining prujinasi;
  - sheet'ning pastdan chiqishi;
  - tugma bosilganda 0.97 ga kichrayishi.
- Doimiy animatsiya faqat ikkita: fon «nafasi» va AI shar (kutish paytida).
- «Harakatni kamaytirish» yoki yengil rejimda hammasi o'chadi.

## 6. Tezlik
Blur'siz kartalar, bitta statik fon rasmi, `transform`/`opacity` animatsiyalari. Yangi kutubxona qo'shilmaydi.
Komponentlar `memo` bilan o'raladi.

## 7. Tegilmaydigan narsalar
Savdo bajarilishi, server API, ma'lumotlar bazasi, kirish tizimi va Binance integratsiyasi o'zgarmaydi. Avto-savdo
xuddi o'sha `/api/autotrade` chaqiruvlarini ishlatadi, faqat ko'rinishi yangi. `LIVE_TRADING_ENABLED` ga tegilmaydi.

## 8. Tekshiruv
- `tsc`, production build, `vitest`.
- 360 / 375 / 390 / 430 px kenglikda gorizontal siljish yo'qligi.
- Holatlar: mehmon, foydalanuvchi, Binance ulangan, API xatosi, sekin tarmoq.
- Dock kontentni yopmasligi.
- Navigatsiya, «Orqaga», AI oynasi va avto-savdo tasdig'i.
- Skrinshotlar namunalar bilan solishtiriladi.
