import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('birinchi ekran fayllari', () => {
  const html = readFileSync('index.html', 'utf8');
  it('til fayli va shrift nomlari build paytida shu joyga yoziladi (vite.config.ts)', () => {
    expect(html).toContain('/*FIRST*/ {}');
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("'/*FIRST*/ {}'");
  });
  it('oldindan so\'raladigan rasmlar kun va tun uchun joyida', () => {
    const names = [...html.matchAll(/'\.\/ui\/([\w/-]+)-' \+ skin/g)].map((m) => m[1]);
    expect(names).toEqual(['fon-keng', 'fon', 'qirra', 'art/candles']);
    for (const n of names) for (const s of ['kun', 'tun']) expect(existsSync(`public/ui/${n}-${s}.webp`)).toBe(true);
  });
});
