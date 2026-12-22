# ApexTrader → Premium Copy Trading: audit va bosqichli reja

Sana: 2026-12-22 · Branch: `feature/copy-trading` · Hech narsa serverga chiqarilmagan.

## 1. Hozir mavjud (ishlaydi)

| Soha | Bor narsa | Qayerda |
|---|---|---|
| Kirish | Telegram (WebApp, widget, bot orqali kod), Google, email+parol; cookie sessiya 14 kun | `auth.py`, `spa_api.py /auth/*`, `main.py` |
| PIN | 4 raqamli PIN, barmoq izi/Face ID — **faqat qurilmada** (localStorage), serverda yo'q | `web/src/engine/applock.ts`, `biometric.ts` |
| Binance | Kalit ulash (shifrlangan, `security.py`), testnet bayrog'i, pul yechish ruxsati tekshiruvi, balans/pozitsiyalar o'qish, kalitni o'chirish | `binance.py`, `/api/keys`, `/api/balance` |
| Avto-savdo | Bitta bot har foydalanuvchiga: yoq/pauza, har savdo %, yelka, maks. pozitsiya, kunlik zarar limiti maydoni, TP1 dan keyin zararsiz | `db.Bot`, `/api/autotrade`, `engine.py` |
| Real buyurtma | `engine._open_live` — **`LIVE_TRADING_ENABLED=1` bo'lmasa real buyurtma yuborilmaydi** (qoida: bu bayroq yoqilmaydi) | `engine.py:138` |
| Signallar | Admin signallari + avtomatik 15M signallar, TP/SL kuzatuvi, natija marjaga nisbatan, statistika | `Signal`, `/api/signals`, `/api/stats`, `autosig/` |
| Balans (umumiy hisob) | USDT to'ldirish (chek bilan), yechish so'rovi, admin tasdig'i, ulush bo'yicha natija | `wallet.py`, `/api/wallet*` |
| AI | Gemini orqali savol-javob, bozor + signal konteksti, limit; foydalanuvchi hisobi konteksti **yo'q** | `assistant.py` |
| Xabarlar | Telegram'ga yangi signal xabari (yoq/o'chir) | `tg_notify`, `send_many` |
| Interfeys | Aurora Obsidian: bosh sahifa, signallar, Market, Balans, Natijalar, Profil, AI, Dock | `web/src` (`feature/aurora-mobile-redesign`, jonli: cf0c548) |

## 2. Spec talab qiladi, lekin yo'q

| # | Talab | Holat | Nima kerak |
|---|---|---|---|
| 1 | 6 raqamli PIN serverda, urinish limiti, tiklash, faol sessiyalar | Yo'q (faqat qurilmada) | Yangi jadvallar: `user_pin` (PBKDF2/argon2 hash), `user_session`; endpointlar; Telegram orqali tiklash |
| 2 | Bosh sahifa: realized PnL, kun/hafta/oy, equity grafigi, risk ekspozitsiyasi | Qisman (equity, upnl, bo'sh mablag') | Binance income history (`/fapi/v1/income`) o'qish; equity tarixini saqlash jadvali |
| 3 | Copy Trading marketplace (lead traderlar, ROI, drawdown, slotlar) | **Yo'q — ilovada lead trader yo'q.** Yagona manba: ApexTrader signallari (qo'lda + 15M avto) | Qaror kerak (§4, 1-savol) |
| 4 | Nusxa sozlamalari: fixed amount/ratio, cross/isolated, slippage, juftlik ro'yxati, mavjud pozitsiyalar | Qisman (% , yelka, maks. pozitsiya) | `Bot` jadvaliga yangi maydonlar + engine'da ularni hisobga olish (savdo mantiqi o'zgaradi) |
| 5 | Boshqaruv markazi: pauza/davom/to'xtatish/favqulodda to'xtash, faoliyat jurnali, xato sabablari | Faqat yoq/pauza | `bot_event` jurnal jadvali; engine xatolarini yozish; favqulodda to'xtash |
| 6 | Pozitsiyalar: TP/SL o'zgartirish, qisman/to'liq yopish, hammasini yopish, buyurtmalar tarixi | Faqat o'qish | **Real buyurtma yuboradi** — qaror kerak (§4, 2-savol) |
| 7 | Risk: kunlik zarar, drawdown, ekspozitsiya, likvidatsiya ogohlantirish | Kunlik zarar maydoni bor | Engine'da tekshiruvlar + ogohlantirishlar |
| 8 | AI foydalanuvchi hisobi ma'lumoti bilan | Yo'q | Kirgan foydalanuvchining pozitsiya/sozlama/jurnalini kontekstga qo'shish (faqat o'qish) |
| 9 | Analitika: PnL kalendari, profit factor, drawdown, long/short, komissiya, eksport | Signal statistikasi bor | Shaxsiy savdolar statistikasi (Trade + income), CSV eksport |
| 10 | Ulanish: ruxsatlar holati, qayta ulash, xato tushuntirishlari | Qisman | Ruxsatlarni ko'rsatish, xato kodlarini o'zbekcha tushuntirish |
| 11 | Ilova ichidagi xabarlar va turlar bo'yicha sozlama | Faqat Telegram signal xabari | `notification` jadvali + turlar bo'yicha sozlamalar |
| 12 | Profil: xavfsizlik markazi, sessiyalar, chiqish tasdiq bilan | Qisman | 1-band bilan birga |

## 3. Cheklovlar va xavfsizlik

- **Real savdo o'chirilgan**: `LIVE_TRADING_ENABLED` yoqilmaydi (doimiy qoida). Shuning uchun hozir Binance kaliti ulangan
  foydalanuvchida «Avto-savdo faol» ko'rinsa ham, bot real buyurtma ochmaydi. Bu interfeysda aniq yozilishi kerak
  (hozir yozilmagan — 1-bosqichda tuzatiladi).
- Binance API: copy trading lead-trader API'si (Binance'ning o'z Copy Trading'i) uchinchi tomon ilovalarga ochiq emas;
  faqat foydalanuvchining o'z hisobida USDT-M futures buyurtmalari mumkin.
- Kalit faqat Futures ruxsati bilan; pul yechish ruxsati bo'lsa rad etiladi (bor, saqlanadi).
- PIN, sessiya va urinish limitlari serverda tekshirilishi kerak (hozir faqat qurilmada).
- Barcha ijro testlari faqat Binance **testnet**da. Real buyurtma ishlab chiqish davomida yuborilmaydi.
- Stop-loss volatil bozorda kafolatlanmasligi interfeysda yoziladi.

## 3a. Holat (2026-12-22): 1–4-bosqich tayyor

- Railway'da `LIVE_TRADING_ENABLED` o'zgaruvchisi yo'qligi tekshirildi: real savdo o'chiq. Ilova endi buni ochiq yozadi.
- `app/applock.py`: server PIN, sessiyalar, WebAuthn, tiklash, parol kirish limiti. Xavfsizlik tekshiruvidagi 7 ta topilma bo'yicha tuzatishlar kiritildi.
- Deploy'da hamma foydalanuvchi bir marta qayta kiradi (eski cookie'ni bekor qilib bo'lmasdi).
- Ma'lum cheklov: hisob parolini bilgan odam xato PIN bilan egasini vaqtincha kutishga majburlashi mumkin; tiklash uni chiqarib tashlaydi.
- Google hisobi Telegram'siz bo'lsa, PIN tiklash faqat yordam orqali.

### 3-bosqich (portfel, strategiyalar, nusxa sozlamalari, premium ko'rinish)

- Portfel: `portfolio.py`, `/api/portfolio` — Binance daromad tarixidan sof natija (kun/hafta/oy/90 kun), hamyon va equity grafigi, long/short va haqiqiy yelka. Faqat o'qish; tarix o'qish daqiqasiga 24 sahifa bilan cheklangan, Binance limit xatosida 3 daqiqa pauza.
- Strategiyalar: `strategies.py`, `/api/strategies` — ikki haqiqiy manba (muallif signallari, 15M avto-signal). O'sish/pasayish hisobiy: har signalga balansning 10% marja, sirpanish va bir vaqtdagi pozitsiyalar kirmagan.
- Sozlamalar ustasi: `copyset.py`, `nx/CopyWizard.tsx`. Saqlash avto-savdoni yoqmaydi. Usta saqlanmagan bot avvalgidek ishlaydi.
- Ko'rinish: `nx/premium.css`, Geist shrifti, 4 ta o'zimiz render qilgan 3D tasvir.
- Xavfsizlik tekshiruvi: 0 kritik, 3 jiddiy, 5 o'rta, 7 past. Tuzatildi: limit himoyasi, stop qo'yilmaganda yopish tartibi (3 urinish; yopilmasa savdo «ochiq» deb kuzatuvda qoladi), hisob almashganda kesh, aniq summa uchun 25% chegara, narxni qayta tekshirish, 1000-prefiksli tangalar, qat'iy turlar.

### 4-bosqich (Nazorat, jurnal, analitika)

- «Natijalar → Nazorat»: kunlik zarar yoyi va limiti, band marja, haqiqiy yelka, favqulodda to'xtatish; pozitsiyalar (likvidatsiya, stop, TP, funding); nusxa jurnali; Binance kaliti ruxsatlari; Telegram xabarlari (bot savdolari, likvidatsiya yaqinlashishi).
- «Natijalar»: PnL taqvimi, yopilgan savdolar tahlili, CSV. Tanga sahifasi: funding, ochiq hajm, long/short nisbati.
- Bot: kunlik limit Binance daromad yozuvidan va ochiq zarar bilan (cross va isolated), sozlanmagan botda ham; `maxExposure`; TP1 dan keyin stop kirish narxiga; qisman yopish birja yozuvidagi narx bilan. Bular faqat real savdo yoqilganda ishlaydi.
- Pozitsiya yopish, TP/SL va hammasini yopish: `MANUAL_ORDERS_ENABLED` (standart o'chiq) + server PIN. O'chiq paytda tugmalar ko'rsatilmaydi. Favqulodda to'xtatish (pauza) har doim ishlaydi.
- Xavfsizlik tekshiruvi: 0 kritik, 5 yuqori, 8 o'rta. Yuqori va o'rta topilmalar bo'yicha tuzatish kiritildi, testlar `tests/test_control.py`.

**Real savdo yoki `MANUAL_ORDERS_ENABLED` yoqilishidan oldin shart:**
1. Testnet'da uchidan-uchiga sinov o'tkazilmagan (hozirgacha faqat soxta birja bilan).
2. BNB'da to'langan komissiya va USDC natijasi kunlik zararga kirmaydi.
3. Himoya bitta server jarayoniga mo'ljallangan: bir nechta ishchi yoki replika qo'shilsa, ikki marta bosishdan himoya qayta qilinishi kerak.

## 4. Egasi qarori (2026-12-22: uchalasiga rozi)

1. **Marketplace**: ilovada lead traderlar yo'q. Taklif: «Strategiyalar» bo'limi — mavjud haqiqiy manbalar
   (ApexTrader qo'lda signallari, 15M avto-signallar) o'z haqiqiy statistikasi bilan. Soxta trader qo'shilmaydi.
2. **Real buyurtmalar (pozitsiyani yopish, TP/SL o'zgartirish, hammasini yopish, favqulodda to'xtash)**: bular
   foydalanuvchining Binance hisobiga real buyurtma yuboradi. Taklif: alohida `MANUAL_ORDERS_ENABLED` bayrog'i
   (standart o'chiq), faqat foydalanuvchi o'zi tasdiqlagan amal, testnet'da sinaladi; yoqish — faqat egasi qarori.
3. **PIN**: hozirgi 4 raqamli qurilma PIN'i 6 raqamli server PIN'iga o'tadi; mavjud foydalanuvchilar keyingi kirishda yangi PIN qo'yadi.

## 5. Bosqichlar

| Bosqich | Tarkib | Backend | Real pulga ta'siri |
|---|---|---|---|
| 1 | Dizayn tizimi, navigatsiya; «real savdo o'chirilgan» holatini halol ko'rsatish | Yo'q | Yo'q |
| 2 | Server PIN (6 raqam, hash, 5 urinish → qulf, Telegram orqali tiklash), faol sessiyalar, chiqish tasdig'i, Profil | Ha (yangi jadvallar) | Yo'q |
| 3 | Dashboard (income history, equity tarixi), Strategiyalar, nusxa sozlamalari ustasi | Ha | Sozlamalar engine'ga ta'sir qiladi — faqat testnet'da sinaladi |
| 4 | Boshqaruv markazi, jurnal, pozitsiyalar/buyurtmalar, risk qoidalari | Ha | 2-savol javobiga bog'liq |
| 5 | AI hisob konteksti bilan (faqat o'qish), analitika, CSV eksport | Ha | Yo'q |
| 6 | Xabarlar (ilova + Telegram, sozlamalar), yakuniy test | Ha | Yo'q |

Har bosqich: tsc, build, vitest, pytest, xavfsizlik tekshiruvi (`security-reviewer`), 360–430 px skrinshotlar.
Hech bir bosqich egasining roziligisiz serverga chiqarilmaydi.
