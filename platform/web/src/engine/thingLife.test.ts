import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OVER, VIEW, unpack } from '../ui/beastPaint';
import { SEATS, type ThingKind } from '../ui/beastRig';
import { WAIT_S, type Life } from './life';
import { thing } from './thingLife';

const DT = 1 / 60, BOX = 124, KINDS = Object.keys(SEATS) as ThingKind[];
const play = (l: Life, s: number, each?: (t: number) => void) => { for (let t = 0; t < s; t += DT) { l.step(DT, BOX, false); each?.(t); } };

/** Modelning har `every`-nuqtasi: joyi va suyaklari (shader qanday hisoblasa, shunday). */
function cloud(kind: ThingKind, every: number) {
  const f = readFileSync(`public/ui/3d/${kind}.bin`), { verts } = unpack(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
  const i16 = new Int16Array(verts), u8 = new Uint8Array(verts), pts: { p: number[]; b: number[]; w: number[] }[] = [];
  for (let i = 0; i < verts.byteLength / 16; i += every) {
    const k = [u8[i * 16 + 11] / 64, u8[i * 16 + 12] / 64];
    pts.push({ p: [0, 1, 2].map((a) => i16[i * 8 + a] / 32767), b: [0, 1, 2].map((a) => u8[i * 16 + 8 + a]), w: [1 - k[0] - k[1], k[0], k[1]] });
  }
  return (m: Float32Array) => pts.map(({ p, b, w }) => [0, 4, 8].map((r) => b.reduce((sum, bone, j) => { const o = bone * 12 + r; return sum + w[j] * (m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 3]); }, 0)));
}

describe.each(KINDS)('%s', (kind) => {
  it('kirib keladi va o\'z joyida to\'xtaydi', () => {
    const l = thing(kind, 200);
    l.step(DT, BOX, false);
    expect(l.place.alpha).toBeLessThan(0.1);
    expect(l.busy).toBe(true);
    play(l, WAIT_S + 1.7);
    expect(l.place).toEqual({ x: 0, y: 0, scale: 1, alpha: 1 });
    expect(l.busy).toBe(false);
  });

  it('doim qimirlaydi, sakramaydi va tuvaldan chiqmaydi', () => {
    const l = thing(kind, 0), at = cloud(kind, 23), v = VIEW[kind], half = (v.span * OVER) / 2;
    l.step(DT, BOX, false);
    let a = at(l.mats), b = a, jerk = 0, far = 0, moved = 0;
    play(l, 24, () => {
      const c = at(l.mats);
      c.forEach((p, i) => {
        expect(p.every(Number.isFinite)).toBe(true);
        const near = 1 + Math.max(0, -p[1]) / 6; // tomoshabinga yaqin nuqta kattaroq ko'rinadi
        far = Math.max(far, Math.abs(p[0] - v.x) * near, Math.abs(p[2] - v.y) * near);
        moved += Math.hypot(p[0] - b[i][0], p[1] - b[i][1], p[2] - b[i][2]);
        if (a !== b) jerk = Math.max(jerk, Math.hypot(p[0] - 2 * b[i][0] + a[i][0], p[1] - 2 * b[i][1] + a[i][1], p[2] - 2 * b[i][2] + a[i][2]));
      });
      a = b; b = c;
    });
    expect(moved).toBeGreaterThan(1);
    expect(far).toBeLessThan(half);
    expect(jerk).toBeLessThan(0.075);
  });

  it('bosilsa javob beradi, ketma-ket bosishga berilmaydi va tinchiydi', () => {
    const l = thing(kind, 0), calm = thing(kind, 0), at = cloud(kind, 41);
    l.step(DT, BOX, false); calm.step(DT, BOX, false);
    l.poke(0);
    let most = 0;
    play(l, 1, () => { calm.step(DT, BOX, false); const [x, y] = [at(l.mats), at(calm.mats)]; most = Math.max(most, ...x.map((p, i) => Math.hypot(p[0] - y[i][0], p[1] - y[i][1], p[2] - y[i][2]))); });
    l.poke(0); // hali javob berib bo'lmagan: ikkinchisi e'tiborsiz
    play(l, 1.2);
    expect(most).toBeGreaterThan(0.2);
    expect(l.busy).toBe(false);
  });

  it('sahifaga qaytilganda darrov ish ko\'rsatadi', () => {
    const l = thing(kind, 0);
    play(l, 0.3);
    l.hello!();
    play(l, 0.6);
    expect(l.busy).toBe(true);
  });
});
