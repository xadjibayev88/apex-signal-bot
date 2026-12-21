# Ziyo — yagona maskot

Ziyo — Xojibayev Islomjon ilovalarining yagona, o'ziga tegishli maskoti (2026-12-17): yumaloq «nur toshi»,
tepasida jingalak nur novdasi, uchida yorug' nuqta. Hech qaysi mavjud personajdan ko'chirilmagan.
Barcha ilovalarda bir xil shakl, faqat ranglar ilovaga moslanadi. Ilova ichida maskot o'sha ilova nomi bilan ataladi
(egasi 2026-12-18): ApexTrader'da «Apex», Safar AI'da «Safar» — `ZiyoCard`ning `name` propi.
Ko'rinishi ham ilova belgisiga moslanadi (egasi 2026-12-18), `variant` propi: `safar` — samolyot va aurora halqa
(Safar AI logosi), `apex` — sham grafigi, to'q tana va nur qanotlari (ApexTrader logosi), `ziyo` — umumiy jingalak novda.
Yuz, kayfiyatlar va harakat hammasida bir xil.

## Fayllar
- `ZiyoMascot.tsx` — maskotning o'zi (SVG). Kayfiyatlar: `idle`, `happy`, `listen`, `think`, `oops`.
  `hop` o'zgarsa sakraydi va uchqun sochadi, `shake` o'zgarsa «yo'q» deb chayqaladi.
- `ZiyoCard.tsx` — burchakdagi maskot tugmasi → «Salom» kartasi → chips, matn maydoni va mikrofon.
  Chips va nima bo'lishi props orqali beriladi, ilovaga bog'liq emas.
- `ziyo.css` — uslub va harakat. Ilova ranglari: `.zy-theme-safar`, `.zy-theme-apex`.
  Yangi ilova uchun shunga o'xshash `.zy-theme-<nom>` qo'shing (`--zy-1/2/3`, `--zy-glow`, `--zy-accent`).
- `public/ziyo/ziyo.svg`, `ziyo-512.png` — logotip, banner va do'kon rasmlari uchun tayyor rasm.

## Harakat qoidalari
- Tugmalar «bosiladigan» 3D: ostida lab, bosilganda 4 px pastga tushadi.
- Paydo bo'lish — prujinali (biroz oshib qaytadi), chiqish — tez.
- Xatoda qisqa chayqalish: 6 px, 3 marta, 0.3 s. Faqat foydalanuvchi bosgan narsaga javoban.
- Ko'z pirpiratish tasodifiy, sahifa yashirin bo'lsa to'xtaydi; doimiy cheksiz harakat yo'q.
- «Kamroq harakat» (prefers-reduced-motion) yoqilsa — faqat yumshoq paydo bo'lish.

## Boshqa ilovaga qo'shish
Shu papkani `src/shared/ziyo` ga ko'chiring va ilova qobig'ida `<ZiyoCard theme="zy-theme-…" … />` ni chizing
(namuna: Safar AI — `src/components/SafarAssistant.tsx`, ApexTrader — `src/components/ApexAssistant.tsx`).
