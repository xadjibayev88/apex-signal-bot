# «Aurora Shisha» rasmlari va tovushlari qanday yasalgan

Ilova bu papkani ishlatmaydi: bu yerda faqat `public/ui/` va `public/sfx/ui/` dagi tayyor fayllarni qayta yasash uchun kod turadi.
Skriptlar ichidagi yo'llar vaqtinchalik `/tmp/claude-0/shisha/` papkasiga qaraydi; ishga tushirishdan oldin o'zingiznikiga almashtiring.
Muhit: Python 3.13 (`pip install bpy==5.3.1 numpy scipy pillow opencv-python-headless`), `buyum/` uchun Node + Playwright + three.

| Nima | Kod | Natija |
|---|---|---|
| Fon (suyuq shisha tasmalar) | `fon.py kun\|tun 810 110 chiqish.png 7` → `ton.py` (matn o'qiladigan ravshanlik) | `ui/fon-{kun,tun}.webp` |
| Tugma va karta qirrasi (9 bo'lak) | `qirra.py kun\|tun chiqish.webp` | `ui/qirra-{kun,tun}.webp` |
| 3D raketa | `raketa.py` → `koz.py` (shisha material) → `webp.py` | `ui/art/rocket-*.webp` |
| Jonli buqa va ayiq | model: `tozala.py` (silliqlash) → `jon/suyak.py` (yengillashtirish, suyak qo'yish) → `jon/joyla.py`; yorug'lik: `jon/osmon.py` (keyin yana `joyla.py`: versiya raqami yangilanadi) | `ui/3d/*` va `src/ui/beastRig.ts` |
| Ularning zaxira rasmi | `node jon/sahna/poster.cjs` | `ui/art/{bull,bear}-*.webp` |
| Qolgan shakllar, raqamlar, AI tomchisi | `buyum/` (three.js) | `ui/art/*`, `ui/raqam-*.webp`, `ui/tomchi*.webp` |
| PIN toshlari | `pin/hammasi.sh` → `pin/atlas.py` | `ui/pin/*.webp` va `src/ui/pinKadr.ts` |
| Tovushlar | `ovoz.py` | `sfx/ui/*.wav` |

Jonivor harakati `src/engine/beastPose.ts` da (sof hisob), ko'rinishi `src/ui/beastPaint.ts` da. Harakatni ilovasiz kadrma-kadr ko'rish:
`node jon/sahna/rasm.cjs chiqish.png '[{"kind":"bull","skin":"dark","act":"toss","u":0.46}]' 300 4` (suyak og'irliklari: `jon/korish.py`).

Buqa va ayiq shakli Hunyuan3D'da yaratilgan (raketa — o'zimizning model). Hunyuan litsenziyasi natijani Yevropa Ittifoqi, Buyuk Britaniya va
Janubiy Koreyada ishlatishga ruxsat bermaydi: ilova o'sha davlatlarga chiqsa, avval bu ikki shakl (`ui/3d/*.bin`, `ui/art/{bull,bear}-*.webp`, `jon/*.npz`) almashtiriladi.
