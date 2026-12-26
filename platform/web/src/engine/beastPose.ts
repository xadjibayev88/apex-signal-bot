// Buqa va ayiqning harakati (egasi 2026-12-26: «Buqa qimirlamayapti, qimirlaydigan qil»). Sof hisob: vaqt → suyaklar matritsasi.
// Yerda turgan tuyoq sirpanmaydi: tana qimirlasa ham oyoq bo'g'imlari o'sha nuqtaga qarab bukiladi (ikki bo'g'imli IK).
// O'qlar: x yon, y orqaga, z tepaga. Burchak — radian; musbat `pitch` — bosh pastga, dum tepaga.
import type { BeastKind, Bones, Vec } from '../ui/beastRig';

type V3 = [number, number, number];
/** 3×4 matritsa, satr bo'yicha. */
type Mat = number[];
type Turn = [pitch: number, roll: number, yaw: number];
/** Tuyoqning turgan joyidan siljishi va bukilishi. */
type Foot = [dx: number, dy: number, dz: number, pitch: number];
type Leg = 'o' | 'p' | 'q' | 'r';

export interface Pose {
  at: V3;
  body: Turn;
  tos: Turn;
  kokrak: Turn;
  boyin: Turn;
  bosh: Turn;
  /** Ko'krak qafasi necha foiz kengaygan. */
  breath: number;
  tail: Turn[];
  feet: Record<Leg, Foot>;
  /** Ayiqning ko'tarilgan qo'li (o oyoq): yelka, tirsak, panja. */
  arm?: [Turn, Turn, Turn];
}

export type Act = 'paw' | 'toss' | 'look' | 'swipe' | 'roar';
export const ACT_S: Record<Act, number> = { paw: 2.3, toss: 1.15, look: 2.2, swipe: 1.25, roar: 1.7 };
/** Tinch turganda navbat bilan bajariladigan ishlar (orasida REST_S dam). */
export const ACTS: Record<BeastKind, readonly Act[]> = { bull: ['paw', 'toss', 'look', 'paw'], bear: ['swipe', 'look', 'roar'] };
export const REST_S = 1.7;
const SETTLE = 6;

const { sin, cos, sqrt, hypot, PI, max, min } = Math;

// ---------- Matritsa ----------
const mul = (a: Mat, b: Mat): Mat => {
  const o = new Array<number>(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
};
export const point = (m: ArrayLike<number>, p: Vec, at = 0): V3 => [0, 4, 8].map((r) => m[at + r] * p[0] + m[at + r + 1] * p[1] + m[at + r + 2] * p[2] + m[at + r + 3]) as V3;
/** Rot matritsasi + `from` nuqtani `to` ga olib boradigan siljish. */
const place = (r: number[], from: Vec, to: Vec): Mat => {
  const m = [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0];
  const q = point(m, from);
  for (let i = 0; i < 3; i++) m[i * 4 + 3] = to[i] - q[i];
  return m;
};
const turn = ([p, r, y]: Turn, s = 1): number[] => {
  const [cx, sx, cy, sy, cz, sz] = [cos(p), sin(p), cos(r), sin(r), cos(y), sin(y)];
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx].map((v) => v * s);
};
const about = (p: Vec, t: Turn, s = 1): Mat => place(turn(t, s), p, p);

const sub = (a: Vec, b: Vec): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): V3 => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const along = (a: Vec, d: Vec, k: number): V3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
/** `a` yo'nalishni `b` ga eng qisqa yo'l bilan buradigan matritsa. */
const arc = (a: V3, b: V3): number[] => {
  const v: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c = dot(a, b), k = 1 / (1 + c);
  return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c];
};

/** Son va boldir: tana qayerda bo'lsa ham to'piq `foot` ga yetadi, tizza o'z tomoniga bukiladi. */
function leg(body: Mat, [hip, knee]: readonly [Vec, Vec], ankle: Vec, foot: V3): [Mat, Mat] {
  const h = point(body, hip), up = sub(knee, hip), low = sub(ankle, knee), rest = sub(ankle, hip), to = sub(foot, h);
  const a = hypot(...up), b = hypot(...low), d = min(max(hypot(...to), Math.abs(a - b) + 1e-3), a + b - 1e-4);
  const r0 = unit(rest), dir = unit(to), side = along(up, r0, -dot(up, r0));
  const t = arc(r0, dir), bend = unit([t[0] * side[0] + t[1] * side[1] + t[2] * side[2], t[3] * side[0] + t[4] * side[1] + t[5] * side[2], t[6] * side[0] + t[7] * side[1] + t[8] * side[2]]);
  const x = (a * a + d * d - b * b) / (2 * d), k = along(along(h, dir, x), bend, sqrt(max(0, a * a - x * x)));
  return [place(arc(unit(up), unit(sub(k, h))), hip, h), place(arc(unit(low), unit(sub(foot, k))), knee, k)];
}

/** Holat → har suyak uchun 12 ta son (rig tartibida). */
export function bones(rig: Bones, p: Pose, out: Float32Array): Float32Array {
  const names = Object.keys(rig), m: Record<string, Mat> = {};
  const mid = rig.tos[1], at: V3 = [...p.at];
  let chest: Mat = [];
  const legs = (['o', 'p', 'q', 'r'] as Leg[]).filter((k) => k !== 'o' || !p.arm);
  const foot = (k: Leg): V3 => { const a = rig[`${k}2`][0], f = p.feet[k]; return [a[0] + f[0], a[1] + f[1], a[2] + f[2]]; };
  for (let n = 0; ; n++) {
    const root = place(turn(p.body), mid, [mid[0] + at[0], mid[1] + at[1], mid[2] + at[2]]);
    m.tos = mul(root, about(mid, p.tos));
    chest = mul(root, about(mid, p.kokrak));
    // Yerdagi tuyoqqa oyoq yetmay qolsa tuyoq emas, tana siljiydi
    let miss = 0;
    if (n < SETTLE) for (const k of legs) {
      const [hip, knee] = rig[`${k}0`], to = sub(foot(k), point(k === 'o' || k === 'p' ? chest : m.tos, hip)), d = hypot(...to);
      const over = (d - (hypot(...sub(knee, hip)) + hypot(...sub(rig[`${k}2`][0], knee))) * 0.9995) * max(0, 1 - p.feet[k][2] / 0.06);
      if (over <= 0) continue;
      miss = max(miss, over);
      for (let i = 0; i < 3; i++) at[i] += (to[i] / d) * over * 0.6;
    }
    if (miss < 1e-4) break;
  }
  const [c0, c1] = rig.kokrak;
  m.kokrak = mul(chest, about([(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2, c0[2]], [0, 0, 0], 1 + p.breath));
  m.boyin = mul(chest, about(rig.boyin[0], p.boyin));
  m.bosh = mul(m.boyin, about(rig.bosh[0], p.bosh));
  p.tail.forEach((t, i) => { if (rig[`d${i}`]) m[`d${i}`] = mul(i ? m[`d${i - 1}`] : m.tos, about(rig[`d${i}`][0], t)); });
  if (p.arm) {
    m.o0 = mul(chest, about(rig.o0[0], p.arm[0]));
    m.o1 = mul(m.o0, about(rig.o1[0], p.arm[1]));
    m.o2 = mul(m.o1, about(rig.o2[0], p.arm[2]));
  }
  for (const k of legs) {
    const ankle = rig[`${k}2`][0];
    [m[`${k}0`], m[`${k}1`]] = leg(k === 'o' || k === 'p' ? chest : m.tos, rig[`${k}0`], ankle, foot(k));
    m[`${k}2`] = place(turn([p.feet[k][3], 0, 0]), ankle, point(m[`${k}1`], ankle)); // havodagi oyoq to'liq cho'zilsa tuyoq to'piqdan uzilmaydi
  }
  names.forEach((n, i) => out.set(m[n], i * 12));
  return out;
}

// ---------- Harakat ----------
/** Tayanch nuqtalar orasida yumshoq yurish: [vaqt 0…1, qiymat]. */
const track = (u: number, ...k: [number, number][]): number => {
  if (u <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (u < k[i][0]) { const [a, va] = k[i - 1], [b, vb] = k[i], x = (u - a) / (b - a); return va + (vb - va) * x * x * (3 - 2 * x); }
  }
  return k[k.length - 1][1];
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

export interface Moment {
  /** Sahna boshlanganidan beri, soniya. */
  t: number;
  /** Yugurish kuchi 0…1 va bosib o'tilgan qadamlar soni. */
  run: number;
  stride: number;
  act: Act | null;
  /** Ishning bajarilishi 0…1. */
  u: number;
  /** Barmoq turgan tomon −1…1: bosh o'sha tomonga sal buriladi. */
  gaze?: number;
  /** To'xtash 0…1: oldi cho'kadi, tana orqaga tortiladi. */
  brake?: number;
}

/** Yugurishda bitta tuyoq: yerda orqaga itaradi, keyin ko'tarilib oldinga o'tadi. */
function gallop(f: number, reach: number, lift: number): Foot {
  const x = f - Math.floor(f), S = 0.4;
  if (x < S) return [0, mix(-reach, reach, x / S), 0, 0];
  const k = (x - S) / (1 - S), e = k * k * (3 - 2 * k), h = sin(PI * k);
  return [0, mix(reach, -reach, e), h * lift, h * 1.0 * (1 - k * 0.5)];
}
const PHASE: Record<Leg, number> = { o: 0, p: 0.13, q: 0.52, r: 0.64 };
/** Turishda oyoqlar oldinga yoki orqaga cho'zilgan; yugurishda tuyoq yelka va chanoq ostida yuradi. */
const UNDER: Record<BeastKind, Record<Leg, number>> = { bull: { o: 0.25, p: 0.23, q: 0.01, r: -0.09 }, bear: { o: 0, p: 0.24, q: -0.10, r: -0.10 } };

export function poseAt(kind: BeastKind, { t, run, stride, act, u, gaze = 0, brake = 0 }: Moment): Pose {
  const bull = kind === 'bull', calm = 1 - run;
  const br = sin(t * 2.3), sway = sin(t * 0.72), slow = sin(t * 0.47 + 1);
  const p: Pose = {
    at: [0.010 * sway * calm, 0, 0.006 * br * calm],
    body: [0, 0.014 * sway * calm, 0.016 * slow * calm],
    tos: [0, 0, 0],
    kokrak: [-0.012 * br * calm, 0, 0],
    boyin: [0.055 * sin(t * 1.15) + 0.03 * br, 0.03 * slow, 0.11 * sin(t * 0.83) + 0.13 * gaze],
    bosh: [0.07 * sin(t * 1.15 - 0.5), 0.06 * sin(t * 0.66), 0.08 * sin(t * 0.83 - 0.5) + 0.17 * gaze],
    breath: 0.032 * br * calm,
    tail: [],
    feet: { o: [0, 0, 0, 0], p: [0, 0, 0, 0], q: [0, 0, 0, 0], r: [0, 0, 0, 0] },
  };
  const whip = 0.55 + 0.45 * sin(t * 0.61) ** 2; // dum goh tinch, goh qattiqroq silkinadi
  for (let i = 0; i < 5; i++) {
    const w = t * 2.6 - i * 0.62, a = (0.10 + 0.055 * i) * whip; // dum uchi aylana chizadi
    p.tail.push(bull ? [0.75 * a * sin(w) - (i ? 0 : 0.12), a * cos(w), 0] : [0.05 * sin(w), 0, 0.10 * sin(w * 0.8)]);
  }
  if (!bull) p.arm = [[0.05 * sin(t * 1.5), 0, 0.05 * sin(t * 0.9)], [0.07 * sin(t * 1.5 - 0.6), 0, 0], [0.10 * sin(t * 1.5 - 1.1), 0, 0]];

  if (act && calm > 0) ACTIONS[act](p, u, calm);

  if (run > 0) {
    const a = stride * 2 * PI, reach = bull ? 0.30 : 0.26, lift = bull ? 0.20 : 0.17;
    for (const k of ['o', 'p', 'q', 'r'] as Leg[]) {
      const g = gallop(stride + PHASE[k], k === 'o' || k === 'p' ? reach : reach * 0.9, lift);
      p.feet[k] = [0, (g[1] + UNDER[kind][k]) * run, g[2] * run, g[3] * run];
    }
    p.at[2] += (0.05 * sin(a + 0.6) - 0.035) * run;
    p.body[0] += 0.13 * sin(a + 2.3) * run;
    p.kokrak[0] += 0.14 * sin(a + 0.4) * run;
    p.tos[0] -= 0.14 * sin(a + 0.1) * run;
    p.boyin[0] += (-0.18 * sin(a + 1.4) + (bull ? 0.04 : -0.05)) * run;
    p.bosh[0] += -0.10 * sin(a + 0.9) * run;
    p.tail.forEach((s, i) => { s[0] += (0.2 * sin(a - i * 0.7) - (bull ? 0.07 : 0)) * run; });
    if (p.arm) { p.arm[0][0] += 0.45 * sin(a) * run; p.arm[1][0] += 0.25 * sin(a - 0.8) * run; }
  }
  if (brake > 0) {
    p.at[1] += 0.05 * brake;
    p.at[2] -= 0.03 * brake;
    p.kokrak[0] += 0.13 * brake;
    p.tos[0] += 0.07 * brake;
    p.boyin[0] -= 0.16 * brake;
  }
  return p;
}

const ACTIONS: Record<Act, (p: Pose, u: number, k: number) => void> = {
  // Yer tepish: oldingi oyoq ko'tariladi, tushib, orqaga ikki marta tirnaydi; bosh past, tana orqaga tortiladi
  paw(p, u, k) {
    const hold = track(u, [0, 0], [0.14, 1], [0.84, 1], [1, 0]) * k;
    const s = Math.min(1.9999, max(0, (u - 0.08) / 0.40)), x = s % 1, on = u > 0.08 && u < 0.88 ? 1 : 0;
    const y = track(x, [0, 0], [0.28, -0.13], [0.42, -0.08], [0.74, 0.27], [1, 0]), z = track(x, [0, 0], [0.26, 0.23], [0.42, 0], [0.70, 0.004], [0.86, 0.13], [1, 0]);
    p.feet.p = [0, y * on * k, z * on * k, track(x, [0, 0], [0.24, 1.15], [0.42, 0], [0.62, 0.12], [0.80, 1.05], [1, 0]) * on * k];
    const dig = track(x, [0, 0], [0.42, 0.2], [0.66, 1], [1, 0]) * on, raise = track(x, [0, 0], [0.26, 1], [0.44, 0]) * on;
    p.at[1] += (0.035 - 0.07 * dig) * hold;
    p.at[2] += (0.040 * raise - 0.020) * hold;
    p.body[0] -= 0.07 * raise * hold;
    p.kokrak[0] += (0.02 + 0.07 * dig) * hold;
    p.boyin[0] += (0.06 + 0.12 * dig) * hold;
    p.boyin[2] -= 0.12 * hold;
    p.bosh[0] += (0.06 - 0.18 * dig) * hold;
    p.bosh[1] += 0.07 * sin(u * 26) * hold;
    p.tail.forEach((t, i) => { t[0] += 0.05 * hold; t[1] += 0.13 * sin(u * 24 - i * 0.7) * hold; });
  },
  // Shox otish: avval egiladi, keyin boshini keskin tepaga otadi va tinchiydi
  toss(p, u, k) {
    const a = track(u, [0, 0], [0.24, 1], [0.46, -1.15], [0.66, 0.30], [0.82, -0.08], [1, 0]) * k, up = track(u, [0.22, 0], [0.46, 1], [0.72, 0.1], [1, 0]) * k;
    p.boyin[0] += a > 0 ? 0.26 * a : 0.46 * a;
    p.bosh[0] += a > 0 ? 0.14 * a : 0.34 * a;
    p.bosh[1] += 0.34 * up;
    p.boyin[2] += 0.12 * up;
    p.kokrak[0] += 0.08 * a;
    p.at[2] += 0.018 * up - 0.012 * max(0, a);
    p.at[1] += 0.03 * max(0, a) - 0.02 * up;
    p.tail.forEach((t, i) => { t[0] += (0.10 - 0.02 * i) * up; });
  },
  look(p, u, k) {
    const a = track(u, [0, 0], [0.22, 1], [0.44, 0.92], [0.60, -0.35], [0.80, -0.30], [1, 0]) * k;
    p.boyin[2] += 0.20 * a;
    p.bosh[2] += 0.24 * a;
    p.bosh[1] += 0.10 * a;
    p.boyin[0] -= 0.10 * Math.abs(a);
  },
  // Ayiq panja uradi: qo'lini orqaga ko'tarib, oldinga-pastga uradi
  swipe(p, u, k) {
    const a = track(u, [0, 0], [0.28, -1], [0.53, 1.06], [0.68, 0.75], [1, 0]) * k, tw = track(u, [0, 0], [0.28, 0.8], [0.55, -1], [0.74, -0.5], [1, 0]) * k;
    if (p.arm) { p.arm[0][0] += 0.52 * a; p.arm[0][2] += -0.34 * tw; p.arm[1][0] += 0.38 * a; p.arm[2][0] += 0.45 * a; }
    p.kokrak[2] += 0.10 * tw;
    p.kokrak[0] += 0.07 * a;
    p.boyin[0] += 0.12 * a;
    p.bosh[2] -= 0.12 * tw;
    p.at[1] -= 0.03 * max(0, a);
  },
  roar(p, u, k) {
    const a = track(u, [0, 0], [0.22, -0.5], [0.42, 1], [0.74, 1], [1, 0]) * k, sh = a > 0.6 ? sin(u * 95) * (a - 0.6) : 0;
    p.boyin[0] -= 0.20 * a;
    p.bosh[0] -= 0.30 * a;
    p.bosh[1] += 0.10 * sh;
    p.bosh[2] += 0.10 * sh;
    p.kokrak[0] -= 0.07 * a;
    p.at[1] += 0.02 * a;
    if (p.arm) { p.arm[0][0] -= 0.30 * a; p.arm[1][0] -= 0.15 * a; }
  },
};

/** Ikki holat orasi: ish almashganda jonivor sakrab ketmaydi, oqib o'tadi. */
export function blend<T>(a: T, b: T, k: number): T {
  if (typeof b === 'number') return ((a as number) + (b - (a as number)) * k) as T;
  if (Array.isArray(b)) return b.map((v, i) => blend((a as unknown[])[i], v, k)) as T;
  return Object.fromEntries(Object.entries(b as object).map(([n, v]) => [n, blend((a as Record<string, unknown>)[n], v, k)])) as T;
}

/** Tinch turgandagi navbat: `t` soniyada nima qilinyapti va qayerigacha. */
export function idleAct(kind: BeastKind, t: number): { act: Act | null; u: number } {
  const list = ACTS[kind], loop = list.reduce((s, a) => s + REST_S + ACT_S[a], 0);
  let x = t % loop;
  for (const a of list) {
    if (x < REST_S) return { act: null, u: 0 };
    x -= REST_S;
    if (x < ACT_S[a]) return { act: a, u: x / ACT_S[a] };
    x -= ACT_S[a];
  }
  return { act: null, u: 0 };
}
