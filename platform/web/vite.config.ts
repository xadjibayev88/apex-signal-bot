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
