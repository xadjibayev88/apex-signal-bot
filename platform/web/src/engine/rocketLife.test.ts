import { describe, expect, it } from 'vitest';
import { WAIT_S } from './life';
import { MIDDLE, PUFFS, SPAN, rocket } from './rocketLife';

const DT = 1 / 60, BOX = 176, HALF = (SPAN * 1.56) / 2;
const nose = (m: Float32Array) => [-m[1] * 0.88 + m[3], -m[5] * 0.88 + m[7], -m[9] * 0.88 + m[11]]; // model burni: y = −0.88
const tail = (m: Float32Array) => [m[1] * 0.9 + m[3], m[5] * 0.9 + m[7], m[9] * 0.9 + m[11]];
const run = (l: ReturnType<typeof rocket>, s: number, each?: (t: number) => void, off = false) => { for (let t = 0; t < s; t += DT) { l.step(DT, BOX, off); each?.(t); } };

describe('raketa', () => {
  it('chetdan kirib, burnini tepaga-o\'ngga qaratib o\'z joyiga keladi', () => {
    const l = rocket(200);
    l.step(DT, BOX, false);
    expect(l.place.x).toBeCloseTo(200, 0);
    run(l, WAIT_S + 1.6);
    expect(Math.hypot(l.place.x, l.place.y)).toBeLessThan(0.5);
    expect(l.place.alpha).toBe(1);
    const [n, d] = [nose(l.mats), tail(l.mats)];
    expect(n[2] - d[2]).toBeGreaterThan(1.2);
    expect(n[0] - d[0]).toBeGreaterThan(0.4);
  });

  it('muallaq turadi: doim biroz qimirlaydi, lekin joyidan ketmaydi va sakramaydi', () => {
    const l = rocket(0), xs: number[] = [], zs: number[] = [];
    let was = nose(l.mats), worst = 0;
    run(l, 16, () => { const n = nose(l.mats); worst = Math.max(worst, Math.hypot(n[0] - was[0], n[1] - was[1], n[2] - was[2])); was = n; xs.push(l.mats[3]); zs.push(l.mats[11]); expect([...l.mats].every(Number.isFinite)).toBe(true); });
    expect(worst).toBeLessThan(0.05);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.12);
    expect(Math.max(...[...xs, ...zs].map(Math.abs))).toBeLessThan(0.45);
  });

  it('pufakchalar chiqib turadi va tuval chetiga yetmasdan eriydi', () => {
    for (const from of [0, 200]) {
      const l = rocket(from);
      let most = 0;
      run(l, 6, () => {
        let alive = 0;
        for (let i = 1; i <= PUFFS; i++) {
          const o = i * 12, size = l.mats[o] * 0.16; // shar radiusi
          if (size < 0.004) continue;
          alive++;
          const y = l.mats[o + 11];
          expect(Math.abs(l.mats[o + 3] - MIDDLE.x) + size).toBeLessThan(HALF);
          expect(Math.abs(y - MIDDLE.z) + size).toBeLessThan(HALF);
        }
        most = Math.max(most, alive);
      });
      expect(most).toBeGreaterThanOrEqual(3);
    }
  });

  it('bosilsa tepaga sakraydi, ketma-ket bosishga berilmaydi', () => {
    const l = rocket(0);
    run(l, 0.2);
    const rest = l.mats[11];
    l.poke(0);
    let top = -9, n = 0;
    run(l, 1.9, () => { top = Math.max(top, l.mats[11]); if (++n === 30) l.poke(1); });
    expect(top - rest).toBeGreaterThan(0.12);
  });

  it('kirish muvaffaqiyatli bo\'lsa ekrandan chiqib ketadi', () => {
    const l = rocket(0);
    run(l, 0.95, undefined, true);
    expect(Math.abs(l.place.y)).toBeLessThan(1);
    run(l, 0.65, undefined, true); // ilova 1.6 soniyada ochiladi (screens/Auth.tsx)
    expect(l.place.y).toBeLessThan(-BOX * 2);
  });
});
