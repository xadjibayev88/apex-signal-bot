import { describe, expect, it } from 'vitest';
import { RIGS, type BeastKind } from '../ui/beastRig';
import { ACTS, ACT_S, REST_S, blend, bones, idleAct, point, poseAt, type Act, type Pose } from './beastPose';

const KINDS: BeastKind[] = ['bull', 'bear'];
const LEGS = ['o', 'p', 'q', 'r'] as const;
const names = (k: BeastKind) => Object.keys(RIGS[k]);
const solve = (k: BeastKind, p: Pose) => bones(RIGS[k], p, new Float32Array(names(k).length * 12));
const still = { run: 0, stride: 0, act: null, u: 0 } as const;
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe.each(KINDS)('%s', (kind) => {
  const at = (m: Float32Array, bone: string, p: readonly [number, number, number]) => point(m, p, names(kind).indexOf(bone) * 12);
  const legs = LEGS.filter((k) => kind === 'bull' || k !== 'o'); // ayiqning o oyog'i — ko'tarilgan qo'li

  it('tinch turganda tuyoqlar yerda qotib turadi, tana esa qimirlaydi', () => {
    const head: number[][] = [];
    for (let t = 0; t < 8; t += 0.1) {
      const m = solve(kind, poseAt(kind, { t, ...still }));
      for (const k of legs) { const foot = RIGS[kind][`${k}2`][0]; expect(far(at(m, `${k}2`, foot), foot)).toBeLessThan(1e-4); }
      head.push(at(m, 'bosh', RIGS[kind].bosh[1]));
    }
    const span = [0, 1, 2].map((i) => Math.max(...head.map((h) => h[i])) - Math.min(...head.map((h) => h[i])));
    expect(Math.hypot(...span)).toBeGreaterThan(0.04);
  });

  it('hech bir harakatda oyoq bo\'g\'imidan uzilmaydi', () => {
    const cases: [Act | null, number, number][] = [];
    for (let i = 0; i <= 24; i++) { cases.push([null, 1, i / 24]); for (const a of new Set(ACTS[kind])) cases.push([a, 0, i / 24]); }
    for (const [act, run, u] of cases) for (const brake of [0, 1]) {
      const m = solve(kind, poseAt(kind, { t: u * 3, run, stride: u, act, u, brake }));
      expect([...m].every(Number.isFinite)).toBe(true);
      for (const k of legs) { const ankle = RIGS[kind][`${k}2`][0]; expect(far(at(m, `${k}1`, ankle), at(m, `${k}2`, ankle)), `${act} ${run} ${u} ${k}`).toBeLessThan(1e-4); }
    }
  });

  it('ish paytida ham yerdagi tuyoqlar sirpanmaydi', () => {
    for (const act of new Set(ACTS[kind])) for (let u = 0; u <= 1; u += 0.02) {
      const pose = poseAt(kind, { t: u * 2, run: 0, stride: 0, act, u }), m = solve(kind, pose);
      for (const k of legs) if (!(act === 'paw' && k === 'p')) { const foot = RIGS[kind][`${k}2`][0]; expect(far(at(m, `${k}2`, foot), foot), `${act} ${u.toFixed(2)} ${k}`).toBeLessThan(0.012); }
    }
  });

  it('kirib kelishdan tinch holatgacha biror kadrda sakramaydi', () => {
    let pose: Pose | null = null, was: Float32Array | null = null, worst = 0;
    for (let f = 0; f < 60 * 14; f++) {
      const t = f / 60, run = Math.max(0, 1 - t), idle = idleAct(kind, Math.max(0, t - 1));
      const want = poseAt(kind, { t, run, stride: Math.min(t, 1) * 2.6, act: idle.act, u: idle.u });
      pose = pose ? blend(pose, want, 1 - Math.exp(-17 / 60)) : want;
      const m = solve(kind, pose);
      if (was) for (const n of names(kind)) worst = Math.max(worst, far(at(m, n, RIGS[kind][n][1]), at(was, n, RIGS[kind][n][1])));
      was = m;
    }
    expect(worst).toBeLessThan(0.08);
  });

  it('navbat: dam, ish, dam, keyingi ish', () => {
    let t = 0;
    for (const act of [...ACTS[kind], ACTS[kind][0]]) {
      expect(idleAct(kind, t + REST_S / 2).act).toBeNull();
      t += REST_S;
      const mid = idleAct(kind, t + ACT_S[act] / 2);
      expect(mid.act).toBe(act);
      expect(mid.u).toBeCloseTo(0.5, 5);
      t += ACT_S[act];
    }
  });
});

it('barmoq tomonga boshini buradi', () => {
  const nose = (gaze: number) => { const m = solve('bull', poseAt('bull', { t: 0, ...still, gaze })); return point(m, RIGS.bull.bosh[1], names('bull').indexOf('bosh') * 12)[0]; };
  expect(Math.abs(nose(1) - nose(-1))).toBeGreaterThan(0.05);
});
