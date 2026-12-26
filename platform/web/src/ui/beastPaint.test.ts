import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RIGS, type BeastKind } from './beastRig';
import { unpack } from './beastPaint';

describe.each<BeastKind>(['bull', 'bear'])('%s.bin', (kind) => {
  const file = readFileSync(`public/ui/3d/${kind}.bin`), { verts, index } = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const n = verts.byteLength / 16, u8 = new Uint8Array(verts), i16 = new Int16Array(verts);

  it('uchburchaklar faqat bor nuqtalarga tayanadi', () => {
    expect(n).toBeGreaterThan(3000);
    expect(index.length % 3).toBe(0);
    expect(index.reduce((a, b) => Math.max(a, b), 0)).toBe(n - 1);
  });

  it('nuqtalar model qutisi ichida, suyak raqamlari ro\'yxatda bor', () => {
    const bones = Object.keys(RIGS[kind]).length;
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) expect(Math.abs(i16[i * 8 + a])).toBeLessThanOrEqual(32767);
      for (let a = 0; a < 3; a++) expect(u8[i * 16 + 8 + a]).toBeLessThan(bones);
    }
  });
});
