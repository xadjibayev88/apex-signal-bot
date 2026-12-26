# «Aurora Shisha» rasmlari va tovushlari qanday yasalgan

Ilova bu papkani ishlatmaydi: bu yerda faqat `public/ui/` va `public/sfx/ui/` dagi tayyor fayllarni qayta yasash uchun kod turadi.
Skriptlar ichidagi yo'llar vaqtinchalik `/tmp/claude-0/shisha/` papkasiga qaraydi; ishga tushirishdan oldin o'zingiznikiga almashtiring.
Muhit: Python 3.13 (`pip install bpy==5.3.1 numpy scipy pillow opencv-python-headless`), `buyum/` uchun Node + Playwright + three.

| Nima | Kod | Natija |
|---|---|---|
| Fon (suyuq shisha tasmalar) | `fon.py kun\|tun 810 110 chiqish.png 7` → `ton.py` (matn o'qiladigan ravshanlik) | `ui/fon-{kun,tun}.webp` |
| Fonning kompyuter uchun yotiq nusxasi | `fon.py kun\|tun 1920 100 out/W-kun.png 9` (tun: `W-tun.png`) → `ton.py` | `ui/fon-keng-{kun,tun}.webp` |
| Tugma va karta qirrasi (9 bo'lak) | `qirra.py kun\|tun chiqish.webp` | `ui/qirra-{kun,tun}.webp` |
| Jonli shakllar | model: buqa va ayiq — `tozala.py` (silliqlash) → `jon/suyak.py` (yengillashtirish, suyak qo'yish), raketa — `jon/raketa.py`, qolgan hammasi (tanga, logotipli tanga `token`, qalqon, shamlar, strelka, olmos, dasta, vilka, signal, suhbat, halqa, kalit, qulf, gildirak, yulduz, chaqmoq) — `jon/buyum.py [nom,…]` (formuladan yasaladi, `pip install scikit-image meshoptimizer`); keyin `jon/joyla.py`; yorug'lik: `jon/osmon.py` (keyin yana `joyla.py`: versiya raqami yangilanadi) | `ui/3d/*` va `src/ui/beastRig.ts` |
| Ularning zaxira rasmi | `node jon/sahna/poster.cjs [bull,coin,…]` | `ui/art/*-{kun,tun}.webp` |
| Harakatsiz qo'ng'iroq, raqamlar | `buyum/` (three.js) | `ui/art/bell-*.webp`, `ui/raqam-*.webp` |
| AI tomchisi (ichida aurora tutuni) | `node tomchi.cjs`: ilovadagi jonli tomchi shaderidan (`src/ui/dropPaint.ts`) olinadi. Rasm o'zgarsa, manzilidagi `?v=` raqami ham oshiriladi (`index.html`, `ui/Drop.tsx`, `nx/Art3D.tsx`) | `ui/tomchi*.webp` |
| PIN toshlari | `pin/hammasi.sh` → `pin/atlas.py` | `ui/pin/*.webp` va `src/ui/pinKadr.ts` |
| Tovushlar | `ovoz.py` | `sfx/ui/*.wav` |

Harakat — `src/engine/beastPose.ts` + `beastLife.ts` (buqa, ayiq) `rocketLife.ts` (raketa, pufakchalar) va `thingLife.ts` (tanga, qalqon, shamlar va boshqalar), sof hisob; ko'rinish — `src/ui/beastPaint.ts`.
Harakatni ilovasiz kadrma-kadr ko'rish: `node jon/sahna/rasm.cjs chiqish.png '[{"kind":"rocket","skin":"dark","from":200,"at":0.9}]' 300 4`
(boshqa imkoniyatlari fayl boshida; suyak og'irliklari: `jon/korish.py`). `raketa.py`, `koz.py`, `webp.py` — avvalgi harakatsiz rasmlar uchun, endi ishlatilmaydi.

Buqa va ayiq shakli Hunyuan3D'da yaratilgan (qolgan hammasi — o'zimizning model). Hunyuan litsenziyasi natijani Yevropa Ittifoqi, Buyuk Britaniya va
Janubiy Koreyada ishlatishga ruxsat bermaydi: ilova o'sha davlatlarga chiqsa, avval bu ikki shakl (`ui/3d/{bull,bear}.bin`, `ui/art/{bull,bear}-*.webp`, `jon/{buqa,ayiq}.rig.npz`) almashtiriladi.
