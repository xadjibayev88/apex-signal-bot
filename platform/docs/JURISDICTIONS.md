# Exchange and jurisdiction restrictions

Checked: 2026-12-23. This is research for counsel, not legal advice. Items marked "not verified" must be confirmed before anyone relies on them.

## What the code enforces
Real orders need all of these: `TRADING_MODE` is not `demo`, `LIVE_TRADING_ENABLED=1`, the user's stated country is in `LIVE_COUNTRIES`, and the user accepted the current terms version. `LIVE_COUNTRIES` is empty, so nobody qualifies. US, CA, GB, CU, IR, KP and SY stay blocked even if listed. Closing a position is not blocked by the country rule.

The country is what the user says it is. Before real trading opens, counsel must decide whether IP checks or identity verification are required.

## Findings

| Area | Finding | Source |
|---|---|---|
| Telegram, crypto | Mini Apps with blockchain or crypto asset functions must use TON, and may not promote other chains. | [Telegram blockchain guidelines](https://core.telegram.org/bots/blockchain-guidelines), [developer terms, section 7](https://telegram.org/tos/bot-developers) |
| Telegram, payments | Digital goods and services must be sold for Telegram Stars. | [Developer terms, section 6.2](https://telegram.org/tos/bot-developers) |
| Binance, countries | Binance publishes a prohibited list. We could not read its contents automatically. | [Binance list](https://www.binance.com/en/legal/list-of-prohibited-countries) (not verified) |
| Binance, futures | Futures have their own agreement and extra country limits. A third party lists the US, Canada, the Netherlands and sanctioned countries. | [Futures agreement](https://www.binance.com/en/binance-futures-services-agreement), [third-party list](https://www.coinperps.com/learn/binance-futures-restricted-countries) (not verified) |
| EU, copy trading | ESMA's briefing says copy trading can count as portfolio management or investment advice, which needs authorisation. | [ESMA briefing](https://www.esma.europa.eu/sites/default/files/2023-03/ESMA35-42-1428_Supervisory_Briefing_on_Copy_Trading.pdf) |
| EU, leverage | Reports say ESMA treats perpetuals as likely CFDs, with a 2x retail limit for crypto. | [Finance Magnates](https://www.financemagnates.com/forex/10x-down-to-2x-has-europe-killed-crypto-perps-even-before-it-started/) |
| UK | Crypto promotions to UK consumers are regulated and enforced, including against foreign firms. The retail ban on crypto derivatives (PS20/10) is from memory. | [Freeths](https://www.freeths.co.uk/insights-events/legal-articles/2026/crypto-promotions-under-fire-fca-takes-high-court-action-against-htx-as-uk-clampdown-intensifies/), [Morgan Lewis](https://www.morganlewis.com/pubs/2026/07/uk-finalises-cryptoasset-rules-key-considerations-for-non-uk-firms) (ban not verified) |
| Uzbekistan | Residents may use only licensed domestic providers. NAPP issues licences. Fines for foreign platforms have been reported. | [NAPP](https://napp.uz/en/news/erlsp), [Lex.uz](https://lex.uz/docs/6185049), [Kursiv](https://uz.kursiv.media/en/2026-08-05/uzbekistan-targets-illegal-foreign-crypto-platforms-with-new-fines/) |
