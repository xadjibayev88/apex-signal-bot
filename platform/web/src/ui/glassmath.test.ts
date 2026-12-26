import { describe, expect, it } from 'vitest';
import { squash, wobble } from '../engine/press';
import { median } from '../engine/lite';
import { lensMap } from './lens';

const scales = (k: Keyframe): number[] => (String(k.scale ?? k.transform).match(/-?\d*\.?\d+/g) ?? []).map(Number);

describe('bosilganda cho\'zilish', () => {
  it('eni ozgina kengayadi, bo\'yi ozgina qisqaradi; keng tugma foizda kamroq o\'zgaradi', () => {
    const wide = squash(340, 56), small = squash(56, 56);
    for (const [sx, sy] of [wide, small]) {
      expect(sx).toBeGreaterThan(1);
      expect(sx).toBeLessThan(1.15);
      expect(sy).toBeLessThan(1);
      expect(sy).toBeGreaterThan(0.85);
    }
    expect(wide[0]).toBeLessThan(small[0]);
  });
  it('qo\'yib yuborilganda tebranib, aynan o\'z holatiga qaytadi', () => {
    const k = wobble(squash(200, 56));
    expect(k.length).toBeGreaterThan(3);
    for (const v of scales(k[k.length - 1]).slice(0, 2)) expect(v).toBeCloseTo(1, 3);
  });
});

describe('linza', () => {
  const W = 120, H = 60, m = lensMap(W, H, 30);
  const at = (x: number, y: number) => [...m.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];
  it('o\'rtasi buzilmaydi, chetlari qarama-qarshi tomonga teng sinadi', () => {
    expect(at(W / 2, H / 2)).toEqual([128, 128, 128, 255]);
    const l = at(0, H / 2)[0], r = at(W - 1, H / 2)[0];
    expect(l).toBeGreaterThan(200);
    expect(r).toBeLessThan(56);
    expect(Math.abs(l - 128 - (128 - r))).toBeLessThanOrEqual(1);
  });
});

it('median — kadr vaqtlari uchun: bitta uzun kadr yengil rejimni yoqmaydi', () => {
  expect(median([])).toBe(0);
  expect(median([16, 17, 16, 180, 16])).toBe(16);
});
