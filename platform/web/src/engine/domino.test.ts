import { describe, expect, it } from 'vitest';
import { fall, hitGap, landAt, lean, restAt, STEP, TILE_D, TILE_H, TOUCH } from './domino';

const RAD = Math.PI / 180;
/** Toshning yuqori burchagi keyingi toshning old yuzidan qancha oldinda (manfiy — ichiga kirgan). */
const gapTo = (a: number, b: number) => {
  const nx = STEP - TILE_D * Math.cos(b * RAD), ny = TILE_D * Math.sin(b * RAD);
  const tx = TILE_H * Math.sin(a * RAD), ty = TILE_H * Math.cos(a * RAD);
  return (nx - tx) * Math.cos(b * RAD) - (ny - ty) * Math.sin(b * RAD);
};

describe('domino zanjiri', () => {
  it.each([4, 6])('%i ta tosh: boshida tik, oxirida yotadi, bir-biriga kirmaydi', (n) => {
    expect(fall(n, 0)).toEqual(new Array(n).fill(0));
    for (let t = 0; t <= restAt(n) + 40; t += 4) {
      const a = fall(n, t);
      for (let i = 0; i < n; i++) {
        expect(a[i]).toBeGreaterThanOrEqual(0);
        expect(a[i]).toBeLessThanOrEqual(90.001);
        if (i < n - 1) expect(gapTo(a[i], a[i + 1])).toBeGreaterThan(-1e-6);
      }
    }
    const rest = fall(n, restAt(n));
    expect(rest[n - 1]).toBeCloseTo(90, 5);
    for (const v of rest.slice(0, -1)) expect(v).toBeGreaterThan(77);
  });
  it('harakat uzilmaydi: bir kadrda 12 darajadan ortiq sakramaydi', () => {
    for (const n of [4, 6]) {
      let prev = fall(n, 0);
      for (let t = 8; t <= restAt(n); t += 8) {
        const a = fall(n, t);
        a.forEach((v, i) => expect(Math.abs(v - prev[i])).toBeLessThan(12));
        prev = a;
      }
    }
  });
  it('to\'lqin tartib bilan boradi va bir soniyadan kam davom etadi', () => {
    expect(TOUCH).toBeCloseTo(lean(0));
    expect(fall(4, hitGap(4) - 1)[1]).toBe(0);
    expect(fall(4, hitGap(4) + 10)[1]).toBeGreaterThan(0);
    for (const n of [4, 6]) expect(restAt(n)).toBeLessThan(650);
    expect(landAt(4)).toBeLessThan(restAt(4));
  });
});
