# «Aurora Shisha» rasmlari va tovushlari qanday yasalgan

Ilova bu papkani ishlatmaydi: bu yerda faqat `public/ui/` va `public/sfx/ui/` dagi tayyor fayllarni qayta yasash uchun kod turadi.
Skriptlar ichidagi yo'llar vaqtinchalik `/tmp/claude-0/shisha/` papkasiga qaraydi; ishga tushirishdan oldin o'zingiznikiga almashtiring.
Muhit: Python 3.13 (`pip install bpy==5.3.1 numpy scipy pillow opencv-python-headless`), `buyum/` uchun Node + Playwright + three.

| Nima | Kod | Natija |
|---|---|---|
| Fon (suyuq shisha tasmalar) | `fon.py kun\|tun 810 110 chiqish.png 7` → `ton.py` (matn o'qiladigan ravshanlik) | `ui/fon-{kun,tun}.webp` |
| Tugma va karta qirrasi (9 bo'lak) | `qirra.py kun\|tun chiqish.webp` | `ui/qirra-{kun,tun}.webp` |
| 3D shakllar: buqa, ayiq, raketa | `tozala.py` (modelni silliqlash), `raketa.py` → `koz.py` (shisha material) → `webp.py` | `ui/art/{bull,bear,rocket}-*.webp` |
| Qolgan shakllar, raqamlar, AI tomchisi | `buyum/` (three.js) | `ui/art/*`, `ui/raqam-*.webp`, `ui/tomchi*.webp` |
| PIN toshlari | `pin/hammasi.sh` → `pin/atlas.py` | `ui/pin/*.webp` va `src/ui/pinKadr.ts` |
| Tovushlar | `ovoz.py` | `sfx/ui/*.wav` |

Buqa va ayiq shakli Hunyuan3D'da yaratilgan (raketa — o'zimizning model). Hunyuan litsenziyasi natijani Yevropa Ittifoqi, Buyuk Britaniya va
Janubiy Koreyada ishlatishga ruxsat bermaydi: ilova o'sha davlatlarga chiqsa, avval bu ikki rasm almashtiriladi.
