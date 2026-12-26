import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

// Har bir build'ning o'z versiyasi: ilova yangi versiyani o'zi aniqlab, yangilanadi.
const BUILD = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);

export default defineConfig({
  base: './',
  build: { outDir: '../app/spa', emptyOutDir: true, assetsDir: 'assets' },
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [
    react(),
    {
      name: 'apex-version',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
      },
    },
    {
      // Birinchi ekranga kerak til fayli va shrift HTML'ning o'zidan yuklana boshlaydi; nomlari faqat build'da ma'lum (index.html dagi FIRST)
      name: 'apex-first-files',
      transformIndexHtml: {
        order: 'post' as const,
        handler(html: string, ctx: { bundle?: Record<string, { type: string; fileName: string; facadeModuleId?: string | null }> }) {
          const lang: Record<string, string> = {};
          const font: Record<string, string> = {};
          for (const f of Object.values(ctx.bundle ?? {})) {
            const l = /locales\/(\w+)\.json$/.exec(f.facadeModuleId ?? '');
            const w = /onest-(latin|cyrillic)-wght-normal-[\w-]+\.woff2$/.exec(f.fileName);
            if (l) lang[l[1]] = `./${f.fileName}`;
            if (w) font[w[1]] = `./${f.fileName}`;
          }
          return html.replace('/*FIRST*/ {}', () => JSON.stringify({ lang, font }));
        },
      },
    },
    {
      // Matnli fayllar shu yerda bir marta siqiladi (x.js.br); server tayyorini beradi: app/precompressed.py
      name: 'apex-brotli',
      writeBundle(o: { dir?: string }) {
        const dir = join(o.dir ?? '', 'assets');
        for (const f of readdirSync(dir).filter((n) => /\.(js|css|svg|json)$/.test(n))) {
          const raw = readFileSync(join(dir, f));
          if (raw.length < 1024) continue;
          const br = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
          if (br.length < raw.length * 0.95) writeFileSync(join(dir, `${f}.br`), br);
        }
      },
    },
  ],
  server: { proxy: { '/api': 'http://localhost:8000', '/static': 'http://localhost:8000' } },
  test: { environment: 'node' },
} as any);
