## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Ilova ko'rinishi: «Aurora Shisha» (egasi 2026-12-26)

- **Uslub faqat `platform/web/src/ui/` da**: `tokens` (rang, harakat) → `base` → `glass` (material) → `controls` → `shell` → `icons` → ekranlar (`home`, `signals`, `wallet`, `stats`, `market`, `profile`, `ai`, `pin`, `wizard`, `auth`) → `wide`. Ranglar oldingi aurora ranglari. Eski uslublar `src/_parked/css/` da, ulanmaydi.
- **Tiniq shisha**: o'rtasi ochiq, chetini tayyor qirra beradi: `border-image: var(--qirra) 84 fill / var(--gr, 28px)`. Burchak 28px dan boshqa bo'lsa o'sha elementga `--gr` yoziladi, keyin `border: 0` yozilmaydi (qirrani o'chiradi). Kartada blur yo'q; jonli sinish (`ui/lens.ts`) faqat qo'zg'almas narsalarda. Yozuv ortida hech narsa suzmaydi.
- **Harakat va ovoz**: tugma `engine/press.ts`, oynani tortish `engine/sheetDrag.ts`, yopilish `engine/leave.ts`, raqam va oyna sahnalari `ui/flow.ts`; CSS'da `:active { transform }` yozilmaydi. Ovoz faqat `engine/uisound.ts` (12 tovush, `public/sfx/ui/`, egasi yuborgan uchtasi — asosiy tugma, yutuq, xato); jim element — `data-sfx="off"`. Natija: `succeeded()` / `failed()` (`engine/tgui.ts`).
- **PIN**: har raqam — shisha domino toshi; sahna `ui/pinStage.ts`, fizikasi `engine/domino.ts`, kadrlar jadvali `ui/pinKadr.ts` (qo'lda tahrirlanmaydi). Raqamlar ekranda ko'rsatilmaydi.
- **3D shakl** faqat karta ichida (`nx/Art3D.tsx`, `public/ui/art/`), bo'sh holat — `<Empty>`. Rasm va tovushlarni qayta yasash: `platform/web/tools/shisha/README.md`. **Hammasi jonli, `drop`, `lock`, `bell` dan tashqari** (egasi 2026-12-26: «tanga, qalqon va shamlar ham qimirlasin»): `nx/Beast.tsx` → `ui/beast.ts` (sahna: bitta WebGL tuval, bir nechta shakl navbat bilan; bosilsa javob beradi, ko'rinmasa yoki ustiga oyna ochilsa chizilmaydi; o'lchamni faqat `ResizeObserver` dan oladi, kadr ichida `clientWidth` o'qilmaydi) → hayoti `engine/beastLife.ts` + `beastPose.ts` (harakatlar `ACTIONS`, navbati `ACTS`; tuyoq yerda sirpanmaydi), `engine/rocketLife.ts` (raketa va pufakchalari) yoki `engine/thingLife.ts` (buyumlar: `SPECS`, `MOVES`) → `ui/beastPaint.ts` (shisha, WebGL). Hammasining sinovi bor. Rasmlari — faqat zaxira.
- **Birinchi ekran tezligi**: fon, til fayli, shrift va shisha qirrasi `index.html` boshidan so'raladi (nomlarini `vite.config.ts` dagi `apex-first-files` yozadi). Birinchi ekranga kerak bo'lmagan har narsa (tovushlar, boshqa bo'limlar) faqat `whenCalm()` (`engine/calm.ts`) orqali yuklanadi.
- **Sakrash bo'lmasin**: ma'lumot kelguncha blok balandligi `engine/keep.ts` (`useKeep`) da eslab qolinadi.
- **Server sahifalari** (`/admin`, `/admin/dashboard`, `/welcome`, `/legal`): material `app/static/shisha.css` (ranglar `tokens.css` dan ko'chirilgan, birga yangilanadi), admin tuzilishi `app/static/panel.css`. Bot va kanalga ketadigan signal rasmi — `app/sigcard.py` (`_glass()`, rasmlari `app/static/karta/`).
- `/ui/`, `/sfx/`, `/3d/` va `/static/` PIN qulfida ham ochiq (`app/applock.py`); yangi ochiq papka shu ro'yxatga ham qo'shiladi.
- Yangi matndan keyin `node scripts/i18n-extract.mjs`, tarjimalar `src/i18n/locales/` (5 til); 360px telefonda ruscha yozuv sig'ishini ham tekshiring.
