---
name: deploy
description: Apexory'ni serverga (Railway) chiqarish tartibi. Kod o'zgarishi tayyor bo'lganda, «chiqar», «deploy» deyilganda ishlatiladi.
---
# Apexory'ni chiqarish

1. Tekshiruv: `cd platform/web && npx tsc --noEmit -p . && npm run build` (natija `platform/app/spa` ga yoziladi, u gitignore'da). Python o'zgargan bo'lsa: `python3 -m py_compile platform/app/*.py`.
2. `git checkout -- platform/web/tsconfig.tsbuildinfo` (keraksiz o'zgarish), keyin commit.
3. Push: `git push origin HEAD:ccr-f6cc7195-cf5hsn` (repo `xadjibayev88/apex-signal-bot`). Rad etilsa: `git fetch origin ccr-f6cc7195-cf5hsn && git merge --no-edit FETCH_HEAD`, qayta push.
4. «Apexory platform image» ishini kuting (`gh api "repos/xadjibayev88/apex-signal-bot/actions/runs?head_sha=<sha>"`) → `completed success`.
5. Railway (1-akkaunt): project `c50378ef-7b83-4f71-8a97-3cb9905f8e35`, env `41bc716f-7877-4824-9ccd-506ebb97b3f6`, service `6042eecc-fd08-40f9-abca-3ab9dd504443`, `DEPLOY_REV=<sha 7>`.
6. Real savdoni egasi 2026-12-23 da o'z hisobi uchun yoqtirgan (`LIVE_ACCESS=owner`). `LIVE_*`, `TRADING_MODE`, `MANUAL_ORDERS_ENABLED` qiymatlarini egasi so'ramasa o'zgartirmang.
