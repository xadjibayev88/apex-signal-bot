# apex-signal-bot (main) — Claude uchun

Egasi o'zbekcha yozadi; javoblar o'zbekcha (lotin). `main` tarmog'i — egasining telefonida (Termux) ishlaydigan bot: @Apex_Trader_Uz kanalidagi signallarni o'qib, Binance USDT-M Futures hisob-kitobini qiladi va reklama filtri bilan kanal nusxalovchi. ApexTrader veb-ilovasi shu reponing `ccr-f6cc7195-cf5hsn` tarmog'ida (alohida papkada).

- **Standart holat DRY-RUN**: pul ishlatilmaydi. Real savdoni yoqadigan sozlamani (kalitlar, rejim) hech qachon o'zingiz o'zgartirmang yoki yoqmang.
- Signal tekshiruvi: R/R ≥ 1:2, kunlik zarar va ochiq pozitsiya limitlari, stop-loss qo'yilmasa pozitsiya darhol yopiladi — bu himoyalarni zaiflashtirmang.
- Sinov: `python -m apexbot.dryrun` (internetsiz) va `tests/` (`python -m pytest tests`). `.py` o'zgarganda hook sintaksisni o'zi tekshiradi.
- Kalitlar faqat telefondagi `.env` da; `.env` ni tahrirlash hook tomonidan to'xtatiladi. Savdo bo'yicha shaxsiy maslahat berilmaydi.
