## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Ilova ko'rinishi, tugma va ovoz (2026-12-23)

- Tugma harakati faqat `platform/web/src/engine/press.ts` da, ovoz faqat `engine/uisound.ts` da (`public/sfx/ui/`). CSS'da `:active { transform }` yozilmaydi; jim element — `data-sfx="off"`. Amal natijasi: `succeeded()` / `failed()` (`engine/tgui.ts`).
- Bosh karta — `nx-aurora nx-lux`, bo'sh holat — `<Empty>` (`nx/Empty.tsx`), 3D shakl faqat karta ichida (`Art3D`). Umumiy sayqal qoidalari: `nx/polish.css` (oxirida yuklanadi).
- `/sfx/` va `/3d/` PIN qulfida ham ochiq (`app/applock.py`); yangi ochiq papka shu ro'yxatga ham qo'shiladi.
