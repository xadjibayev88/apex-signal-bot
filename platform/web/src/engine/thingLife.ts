// Shisha buyumlarning hayoti (egasi 2026-12-26): tanga, qalqon, shamlar, olmos, strelka, tangalar dastasi, vilka va har sahifaga bittadan:
// logotipli tanga, signal, suhbat, halqa (avatar atrofida), kalit, qulf, gildiraklar, yulduz, chaqmoq.
// Har biri o'ziga xos kiradi, muallaq turib sekin buriladi, navbat bilan ish qiladi va bosilsa javob beradi. Harakatlar qo'shiluvchi:
// har biri nol tezlikda boshlanib nolda tugaydi, shuning uchun ustma-ust kelsa ham sakrash bo'lmaydi.
// O'qlar: x o'ngga, z tepaga, −y tomoshabin tomonda. Qismlarning modeldagi joyi — ui/beastRig.ts SEATS.
import { SEATS, type ThingKind, type Vec } from '../ui/beastRig';
import { GAZE_S, REACT_GAP_S, WAIT_S, clamp, smooth, track, type Life } from './life';

const { sin, cos, PI, max, exp } = Math;
const TURN = 2 * PI;

/** Butun buyum: o'rni, tikka o'q atrofida burilishi, tomoshabinga engashishi, yonga og'ishi, kattaligi. */
interface Pose { x: number; z: number; yaw: number; pitch: number; roll: number; grow: number }
type Mat = readonly (readonly number[])[];
/** Bitta qism: siljishi, o'z markazidan kattaligi va burilishi. `a` — harakatlar qo'shadigan burchak, uni `finish` burilishga (`m`) aylantiradi. */
interface Part { x: number; y: number; z: number; grow: number; a: number; m: Mat | null }
type Act = 'toss' | 'twirl' | 'nod' | 'guard' | 'wave' | 'climb' | 'dip' | 'dart' | 'jolt' | 'pulse' | 'chat' | 'orbit' | 'unlock' | 'click' | 'whirr' | 'spark' | 'strike';
/** `u` — harakatning 0…1 vaqti, `side` — barmoq qaysi tomonda bosgan (−1…1). */
type Move = (u: number, p: Pose, parts: Part[], side: number) => void;

const ACT_S: Record<Act, number> = { toss: 2.1, twirl: 2.1, nod: 1.8, guard: 1.35, wave: 1.7, climb: 2.8, dip: 2.6, dart: 1.6, jolt: 1.5, pulse: 1.7, chat: 1.7, orbit: 2.1, unlock: 1.8, click: 1.9, whirr: 2.1, spark: 1.7, strike: 1.5 };

interface Spec {
  acts: readonly Act[];
  react: Act;
  /** Tinch burilish: kengligi (rad), tezligi; `spin` — to'xtovsiz aylanish (rad/s). */
  sway: number;
  rate: number;
  /** Doimiy engashish: ustki yuzasi ko'rinsin. */
  lean?: number;
  spin?: number;
  bob: number;
  enter: number;
  /** Kirish: `e` 0 → 1. Oxirida hech narsa qo'shmaydi. */
  come: (e: number, p: Pose, parts: Part[], place: Life['place'], from: number, box: number) => void;
  moves?: Partial<Record<Act, Move>>;
  alive?: (t: number, parts: Part[]) => void;
  /** Harakat tugagach qismlar qaysi burchakda qoladi (qaytmaydi, shu joydan davom etadi). */
  leaves?: Partial<Record<Act, (side: number) => number>>;
  /** Hamma harakatdan keyin: qismlarning yakuniy burilishi. */
  finish?: (t: number, parts: Part[]) => void;
}

/** Yonga og'ish · engashish · tikka o'qda burilish. */
function basis(yaw: number, pitch: number, roll: number): number[][] {
  const [cy, sy, cp, sp, cr, sr] = [cos(yaw), sin(yaw), cos(pitch), sin(pitch), cos(roll), sin(roll)], a = [cy, -sy, 0], b = [cp * sy, cp * cy, -sp], c = [sp * sy, sp * cy, cp];
  return [[0, 1, 2].map((k) => cr * a[k] + sr * c[k]), b, [0, 1, 2].map((k) => -sr * a[k] + cr * c[k])];
}
/** Berilgan o'q atrofida burilish. */
function about([x, y, z]: Vec, a: number): number[][] {
  const c = cos(a), s = sin(a), k = 1 - c;
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
}
/** Kichikdan o'z kattaligiga ochiladi: `at` da boshlanadi. */
const pop = (e: number, at: number, len: number): number => spring((e - at) / len) - 1;

/** 0 → 1, oxirida bir oz oshib qaytadi. */
const spring = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : 1 - exp(-6.2 * v) * cos(9.4 * v) * (1 - v * v * v));
/** Sakrash yoyi va qo'nishdagi mayda tebranish. */
const arc = (v: number): number => (v <= 0 || v >= 1 ? 0 : 4 * v * (1 - v));
const ring = (v: number, turns: number, fade = 5): number => (v <= 0 || v >= 1 ? 0 : sin(v * TURN * turns) * exp(-fade * v) * (1 - v));
/** 0 → 1: yumshoq boshlanib, bir tekis aylanib, yumshoq to'xtaydi. */
const whirl = (v: number, r = 0.25): number => (v < r ? (v * v) / (2 * r) : v > 1 - r ? 1 - r - ((1 - v) * (1 - v)) / (2 * r) : v - r / 2) / (1 - r);
const hump = (v: number): number => (v <= 0 || v >= 1 ? 0 : sin(PI * v) ** 2);

/** O'ngdan uchib kiradi, yo'lda `turn` radian buriladi. */
const glide = (turn: number): Spec['come'] => (e, p, _parts, place, from, box) => {
  const left = (1 - e) ** 2.6;
  place.x = from * left;
  place.y = box * 0.22 * left;
  place.scale = 1 - 0.25 * left;
  place.alpha = smooth(0, 0.16, e);
  p.yaw -= turn * (1 - smooth(0.04, 0.94, e));
  p.roll += 0.34 * (1 - smooth(0.2, 0.8, e)) - 0.16 * hump((e - 0.55) / 0.45);
};

/** Harakatlar: hammasi 0 da boshlanib 0 da (yoki to'liq aylanib) tugaydi. */
const MOVES: Record<Act, Move> = {
  // Tanga tashlanadi: cho'kadi, havoda ikki marta ag'dariladi, qo'nib tebranadi
  toss(u, p, _parts, side) {
    const fly = clamp((u - 0.12) / 0.6, 0, 1), down = (u - 0.72) / 0.28;
    p.z += 0.62 * arc(fly) - 0.13 * hump(u / 0.2) - 0.07 * hump(down / 0.42);
    p.pitch += 2 * TURN * whirl(fly);
    p.roll += (0.1 + 0.08 * side) * hump(fly) + 0.13 * ring(down, 2.2);
    p.grow += 0.05 * arc(fly);
  },
  twirl(u, p) {
    p.yaw += track(u, [0, 0], [0.13, -0.32], [1, 0]) + TURN * smooth(0.1, 1, u) ** 0.72;
    p.z += 0.09 * hump(u);
  },
  nod(u, p) {
    const a = hump(u);
    p.roll += 0.17 * a * sin(u * 2 * TURN);
    p.x += 0.05 * a * sin(u * 2 * TURN + 0.6);
  },
  // Qalqon himoyaga chiqadi: orqaga tortiladi, oldinga otiladi, belgisi ko'tariladi
  guard(u, p, parts, side) {
    p.grow += track(u, [0, 0], [0.15, -0.07], [0.33, 0.15], [0.5, 0.1], [0.76, -0.02], [1, 0]);
    p.pitch += track(u, [0, 0], [0.15, 0.16], [0.33, -0.2], [0.56, 0.07], [0.78, -0.03], [1, 0]);
    p.yaw += track(u, [0, 0], [0.33, 0.3 * side], [0.7, -0.08 * side], [1, 0]);
    if (parts[1]) parts[1].y += track(u, [0, 0], [0.2, 0.06], [0.38, -0.17], [0.62, -0.11], [1, 0]);
  },
  // Qismlar navbat bilan sakraydi
  wave(u, _p, parts, side) {
    const n = parts.length, back = side > 0.25;
    parts.forEach((q, i) => {
      const v = clamp((u - (0.36 * (back ? n - 1 - i : i)) / max(1, n - 1)) / 0.6, 0, 1), up = clamp((v - 0.16) / 0.5, 0, 1);
      q.z += 0.34 * arc(up) - 0.09 * hump(v / 0.24) - 0.05 * hump((v - 0.66) / 0.24);
      q.grow += 0.06 * hump(up);
    });
  },
  climb() {},
  dip() {},
  // Strelka orqaga tortilib, oldinga otiladi
  dart(u, p) {
    const d = track(u, [0, 0], [0.24, -0.2], [0.44, 0.4], [0.62, 0.3], [0.84, -0.04], [1, 0]);
    p.x += 0.8 * d;
    p.z += 0.6 * d;
    p.grow += track(u, [0, 0], [0.24, -0.07], [0.44, 0.07], [0.7, 0], [1, 0]);
    p.roll += track(u, [0, 0], [0.24, 0.12], [0.44, -0.1], [0.7, 0.02], [1, 0]);
  },
  jolt(u, p) {
    p.z += 0.2 * track(u, [0, 0], [0.2, -0.4], [0.38, 1], [0.6, 0.7], [1, 0]);
    p.roll += 0.12 * ring((u - 0.36) / 0.5, 3, 2);
  },
  // Signal: nuqta siqilib otiladi, to'lqinlar undan navbat bilan tarqaladi
  pulse(u, p, parts) {
    parts[0].grow += track(u, [0, 0], [0.12, -0.2], [0.3, 0.3], [0.55, -0.04], [0.8, 0]);
    [1, 3].forEach((i, k) => { const v = track(u - 0.13 * k, [0.12, 0], [0.24, -0.1], [0.46, 0.17], [0.7, -0.03], [0.86, 0]); parts[i].grow += v; parts[i + 1].grow += v; });
    p.grow += 0.03 * hump(u);
  },
  // Suhbat: avval orqadagi, keyin oldindagi pufak gapiradi
  chat(u, _p, parts, side) {
    const [far, near] = side > 0.25 ? [hump(u / 0.56), hump((u - 0.4) / 0.6)] : [hump((u - 0.4) / 0.6), hump(u / 0.56)];
    parts[0].z += 0.26 * far; parts[0].x += 0.06 * far; parts[0].grow += 0.14 * far;
    for (let i = 1; i < 5; i++) { parts[i].z += 0.2 * near; parts[i].x -= 0.05 * near; parts[i].y -= 0.12 * near; }
    for (let i = 2; i < 5; i++) parts[i].z += 0.1 * arc((u - 0.12 - 0.09 * i) / 0.3) * (side > 0.25 ? 0 : 1);
  },
  // Halqa: ikkala sharcha to'liq bir marta aylanib chiqadi
  orbit(u, p, parts, side) {
    const turn = TURN * whirl(u) * (side < -0.25 ? -1 : 1);
    parts[2].a += turn; parts[3].a -= turn;
    p.grow += 0.045 * hump(u);
  },
  // Kalit o'z o'qi atrofida buraladi, sal ichkariga kiradi va qaytadi
  unlock(u, p, parts) {
    const go = track(u, [0, 0], [0.16, -0.5], [0.34, 1], [0.72, 1], [1, 0]);
    p.x += 0.11 * go; p.z -= 0.1 * go;
    parts[0].a += track(u, [0.3, 0], [0.42, -0.12], [0.8, TURN]);
  },
  // Qulf ochiladi: halqasi ko'tarilib yonga buriladi, keyin qaytib «chiq» etib yopiladi
  click(u, p, parts) {
    parts[2].z += track(u, [0, 0], [0.14, -0.02], [0.32, 0.23], [0.66, 0.23], [0.8, -0.015], [0.88, 0]);
    parts[2].a += track(u, [0.24, 0], [0.44, -0.75], [0.52, -0.7], [0.7, 0]);
    p.z += track(u, [0, 0], [0.14, -0.05], [0.32, 0.04], [0.7, 0.03], [0.82, -0.07], [1, 0]);
    p.roll += 0.06 * ring((u - 0.74) / 0.26, 1.6, 2);
    p.grow += track(u, [0.7, 0], [0.8, 0.04], [1, 0]);
  },
  // Gildiraklar tezlashib aylanadi
  whirr(u, p, parts, side) {
    const turn = WHIRR * whirl(u, 0.4) * (side < -0.25 ? -1 : 1);
    for (const q of parts) q.a += turn;
    p.z += 0.05 * hump(u);
  },
  // Yulduz chaqnaydi: siqiladi, aylanib kattalashadi
  spark(u, p, _parts, side) {
    p.grow += track(u, [0, 0], [0.16, -0.12], [0.42, 0.16], [0.7, 0.05], [1, 0]);
    p.roll += TURN * smooth(0.1, 0.94, u) * (side < -0.25 ? -1 : 1);
    p.z += 0.1 * hump((u - 0.1) / 0.8);
  },
  // Chaqmoq uradi: tepaga tortilib, pastga otiladi va titrab to'xtaydi
  strike(u, p) {
    const d = track(u, [0, 0], [0.24, 0.24], [0.42, -0.3], [0.62, -0.06], [0.8, 0.03], [1, 0]);
    p.z += d; p.x += 0.42 * d;
    p.grow += track(u, [0, 0], [0.24, -0.08], [0.44, 0.13], [0.7, 0], [1, 0]);
    p.roll += track(u, [0, 0], [0.24, 0.16], [0.42, -0.12], [0.62, 0.04], [1, 0]) + 0.05 * ring((u - 0.46) / 0.5, 2.5, 2);
  },
};

const drift = (t: number, a: number, k: number): number => sin(t * a + k) * 0.62 + sin(t * a * 1.73 + k * 2.1) * 0.38;

const SPECS: Record<ThingKind, Spec> = {
  coin: {
    acts: ['toss', 'twirl', 'nod'], react: 'toss', sway: 0.42, rate: 0.85, bob: 0.045, enter: 1.5,
    // Tepadan ag'darilib tushadi, bir marta sakrab joylashadi
    come(e, p, _parts, place, _from, box) {
      const fall = clamp(e / 0.46, 0, 1), hop = clamp((e - 0.46) / 0.34, 0, 1);
      place.y = -box * 1.15 * (1 - fall * fall);
      place.alpha = smooth(0, 0.14, e);
      p.z += 0.42 * arc(hop) - 0.05 * hump((e - 0.4) / 0.14) + 0.03 * ring((e - 0.8) / 0.2, 1);
      p.pitch -= TURN * (1 - fall) + TURN * (1 - smooth(0, 1, hop));
      p.roll += 0.2 * (1 - fall) - 0.12 * hump(hop) + 0.05 * ring((e - 0.8) / 0.2, 1.5, 3);
    },
  },
  shield: {
    acts: ['guard', 'twirl', 'nod'], react: 'guard', sway: 0.32, rate: 0.75, bob: 0.05, enter: 1.5,
    come(e, p, parts, place, from, box) {
      glide(TURN)(clamp(e / 0.86, 0, 1), p, parts, place, from, box);
      parts[1].y += track(e, [0, 0.24], [0.62, 0.24], [0.84, -0.1], [1, 0]);
    },
  },
  candles: {
    acts: ['climb', 'wave', 'dip', 'twirl'], react: 'wave', sway: 0.34, rate: 0.62, bob: 0.02, enter: 1.5,
    // Yerdan birin-ketin o'sib chiqadi
    come(e, p, parts, place) {
      place.alpha = smooth(0, 0.08, e);
      p.yaw -= 0.9 * (1 - smooth(0.1, 1, e));
      for (let i = 0; i < 3; i++) {
        const g = spring((e - 0.16 * i) / 0.66), h = CANDLE[i];
        for (let k = 0; k < 4; k++) { const q = parts[i * 4 + k]; q.grow += g - 1; q.z += (g - 1) * h; }
      }
    },
    // Bozor kabi: har shamning ochilish-yopilish narxi va «shoxlari» sekin o'zgarib turadi
    alive(t, parts) {
      for (let i = 0; i < 3; i++) {
        const top = 0.085 * drift(t, 1.15, i * 2.4), low = 0.07 * drift(t, 0.9, i * 1.7 + 4);
        parts[i * 4].z += low + 0.05 * drift(t, 1.5, i + 9);
        parts[i * 4 + 1].z += low;
        parts[i * 4 + 2].z += top;
        parts[i * 4 + 3].z += top + 0.06 * drift(t, 1.35, i * 3.1 + 2);
      }
    },
    moves: {
      wave(u, _p, parts, side) {
        for (let i = 0; i < 3; i++) {
          const v = clamp((u - 0.18 * (side > 0.25 ? 2 - i : i)) / 0.6, 0, 1), up = clamp((v - 0.18) / 0.5, 0, 1), jump = 0.36 * arc(up), sink = 0.12 * hump(v / 0.26) + 0.09 * hump((v - 0.66) / 0.26), pull = 0.07 * hump(up);
          for (let k = 0; k < 4; k++) parts[i * 4 + k].z += jump + (k > 1 ? pull - sink : 0) - (k === 0 ? pull * 0.8 : 0) + (k === 3 ? 0.05 * hump(up) : 0);
        }
      },
      climb: (u, _p, parts) => market(u, parts, [0.05, 0.14, 0.3], [0, 0.03, 0.08]),
      dip: (u, _p, parts) => market(u, parts, [0.1, -0.12, -0.26], [0.03, -0.1, -0.16]),
    },
  },
  arrow: { acts: ['dart', 'twirl', 'nod'], react: 'dart', sway: 0.3, rate: 0.8, bob: 0.045, enter: 1.35, come: glide(-1.2) },
  gem: { acts: ['wave', 'nod'], react: 'twirl', sway: 0, rate: 0, spin: 0.55, lean: -0.12, bob: 0.05, enter: 1.5, come: glide(TURN) },
  stack: {
    acts: ['wave', 'nod', 'twirl'], react: 'wave', sway: 0.36, rate: 0.7, lean: -0.36, bob: 0.02, enter: 1.6,
    come(e, _p, parts, place, _from, box) {
      place.alpha = smooth(0, 0.08, e);
      place.y = -box * 0.12 * (1 - smooth(0, 0.7, e));
      parts.forEach((q, i) => { const v = clamp((e - 0.11 * i) / 0.5, 0, 1); q.z += 1.5 * (1 - v * v) + 0.12 * arc((v - 1 + (e - 0.11 * i - 0.5) / 0.2)); q.grow -= 1 - smooth(0, 0.3, v); });
    },
    alive(t, parts) { parts.forEach((q, i) => { q.z += 0.016 * sin(t * 1.4 - i * 0.7) * (i < 4 ? i + 1 : 2); q.x += 0.012 * sin(t * 0.9 + i * 1.3); }); },
  },
  plug: { acts: ['jolt', 'nod', 'twirl'], react: 'jolt', sway: 0.34, rate: 0.8, bob: 0.05, enter: 1.4, come: glide(TURN) },
  token: {
    acts: ['nod', 'twirl', 'toss'], react: 'toss', sway: 0.36, rate: 0.8, bob: 0.03, enter: 1.5,
    come(e, p, _parts, place) {
      place.alpha = smooth(0, 0.14, e);
      p.grow += pop(e, 0, 0.6) * 0.45;
      p.yaw -= 1.5 * TURN * (1 - smooth(0, 1, e)) ** 1.3;
    },
  },
  signal: {
    acts: ['pulse', 'twirl', 'pulse', 'nod'], react: 'pulse', sway: 0.3, rate: 0.7, bob: 0.02, enter: 1.4,
    come(e, p, parts, place) {
      place.alpha = smooth(0, 0.08, e);
      p.yaw -= 0.9 * (1 - smooth(0.1, 1, e));
      parts.forEach((q, i) => { q.grow += pop(e, [0, 0.16, 0.16, 0.32, 0.32][i], 0.6) * (i ? 0.8 : 1); });
    },
    // Tinch paytda ham sekin efirda: to'lqinlar nafas oladi
    alive(t, parts) { parts.forEach((q, i) => { q.grow += 0.028 * sin(t * 2.1 - [0, 0.9, 0.9, 1.8, 1.8][i]); }); },
  },
  talk: {
    acts: ['chat', 'nod', 'chat', 'twirl'], react: 'chat', sway: 0.26, rate: 0.75, bob: 0.02, enter: 1.5,
    come(e, p, parts, place) {
      place.alpha = smooth(0, 0.08, e);
      p.yaw -= 0.6 * (1 - smooth(0, 1, e));
      parts.forEach((q, i) => { q.grow += pop(e, [0.3, 0, 0.36, 0.44, 0.52][i], 0.48) * (i > 1 ? 1 : 0.85); });
    },
    // Uch nuqta yozyapti: navbat bilan ko'tariladi
    alive(t, parts) {
      const v = (t / 2.3) % 1;
      for (let i = 0; i < 3; i++) parts[2 + i].z += 0.075 * hump((v - 0.13 * i) / 0.34);
      parts[0].z += 0.022 * sin(t * 1.3 + 2); parts[0].x += 0.014 * sin(t * 0.9);
    },
  },
  halo: {
    acts: ['orbit'], react: 'orbit', sway: 0, rate: 0, bob: 0, enter: 1.6,
    come(e, p, parts, place) {
      place.alpha = smooth(0, 0.2, e);
      p.grow += pop(e, 0, 0.7) * 0.3;
      parts[0].a += 1.1 * (1 - smooth(0, 1, e)); parts[1].a -= 1.4 * (1 - smooth(0, 1, e));
      parts[2].a -= TURN * 0.7 * (1 - smooth(0, 1, e)); parts[3].a += TURN * 0.7 * (1 - smooth(0, 1, e));
    },
    // Ikki halqa ozgina og'ib turadi (avatarga tegmaydi), sharchalar ular bo'ylab yuradi
    finish(t, parts) {
      const tilt = [basis(0.36 * sin(t * 0.52), 0.34 * cos(t * 0.43) + parts[0].a, 0), basis(0.42 * cos(t * 0.47 + 1), 0.36 * sin(t * 0.55 + 2) + parts[1].a, 0)];
      [[0.93, 0.62, 0.4], [0.8, -0.85, 3.4]].forEach(([r, rate, from], i) => {
        const a = from + t * rate + parts[2 + i].a, x = r * cos(a), z = r * sin(a), m = tilt[i];
        parts[i].m = m;
        parts[2 + i].x += m[0][0] * x + m[0][2] * z; parts[2 + i].y += m[1][0] * x + m[1][2] * z; parts[2 + i].z += m[2][0] * x + m[2][2] * z;
      });
    },
  },
  key: {
    acts: ['unlock', 'nod', 'twirl'], react: 'unlock', sway: 0.3, rate: 0.8, bob: 0.045, enter: 1.5, come: glide(TURN),
    finish(t, parts) { parts[0].m = about(KEY_AXIS, parts[0].a + 0.16 * sin(t * 1.2)); },
  },
  lock: {
    acts: ['click', 'nod', 'twirl'], react: 'click', sway: 0.32, rate: 0.75, bob: 0.04, enter: 1.6,
    // Ochiq holda uchib kiradi va joyida yopiladi
    come(e, p, parts, place, from, box) {
      glide(TURN)(clamp(e / 0.76, 0, 1), p, parts, place, from, box);
      parts[2].z += track(e, [0, 0.23], [0.72, 0.23], [0.86, -0.015], [0.93, 0]);
      parts[2].a += track(e, [0, -0.75], [0.56, -0.75], [0.76, 0]);
      p.z -= 0.06 * hump((e - 0.78) / 0.22);
    },
    finish(_t, parts) { parts[2].m = basis(parts[2].a, 0, 0); },
  },
  gears: {
    acts: ['whirr', 'nod', 'twirl'], react: 'whirr', sway: 0.3, rate: 0.7, bob: 0.025, enter: 1.5,
    come(e, p, parts, place, from, box) {
      glide(0.9)(e, p, parts, place, from, box);
      for (const q of parts) q.a -= TURN * 0.8 * (1 - e) ** 2.6;
    },
    leaves: { whirr: (side) => (side < -0.25 ? -WHIRR : WHIRR) },
    // Tishlar bir-biriga tushib turadi: 10 va 7 tishli, boshlang'ich burchak o'rtadagi chiziqdan hisoblangan
    finish(t, parts) { const a = 0.42 * t + parts[0].a; parts[0].m = basis(0, 0, a); parts[1].m = basis(0, 0, MESH - (10 / 7) * a); },
  },
  star: {
    acts: ['spark', 'twirl', 'nod'], react: 'spark', sway: 0.36, rate: 0.8, bob: 0.045, enter: 1.5,
    come(e, p, _parts, place) {
      place.alpha = smooth(0, 0.12, e);
      p.grow += pop(e, 0, 0.66) * 0.75;
      p.roll -= TURN * 0.8 * (1 - smooth(0, 0.86, e)) ** 1.4;
    },
  },
  bolt: {
    acts: ['strike', 'twirl', 'nod'], react: 'strike', sway: 0.32, rate: 0.8, bob: 0.04, enter: 1.2,
    // Tepadan uradi
    come(e, p, _parts, place, _from, box) {
      const fall = clamp(e / 0.4, 0, 1);
      place.y = -box * 1.1 * (1 - fall * fall);
      place.x = box * 0.45 * (1 - fall * fall);
      place.alpha = smooth(0, 0.12, e);
      p.roll += 0.3 * (1 - fall) + 0.14 * ring((e - 0.4) / 0.6, 2, 3);
      p.z -= 0.14 * hump((e - 0.36) / 0.3);
      p.grow += 0.1 * hump((e - 0.36) / 0.4);
    },
  },
};

/** Kalitning o'z o'qi (halqasidan tishiga). */
const KEY_AXIS: Vec = [0.731, 0, -0.682];
/** Kichik gildirakning boshlang'ich burchagi: tishi kattasining o'yig'iga to'g'ri keladi. */
const MESH = (-23.43 * PI) / 180;
const WHIRR = TURN * 0.6;

/** Sham markazidan pastki uchigacha: o'sish shu nuqtadan boshlanadi (qism o'z markazidan kattalashadi, farqini siljish yopadi). */
const CANDLE = [0.63, 0.76, 0.86];

/** Shamlar darajasi o'zgaradi, bir oz turadi va qaytadi: `top`, `low` — yopilish va ochilish narxining siljishi. */
function market(u: number, parts: Part[], top: number[], low: number[]): void {
  for (let i = 0; i < 3; i++) {
    const v = track(u - 0.05 * i, [0, 0], [0.26, 1.1], [0.36, 1], [0.6, 1], [0.86, -0.04], [0.9, 0]);
    parts[i * 4].z += low[i] * 1.1 * v;
    parts[i * 4 + 1].z += low[i] * v;
    parts[i * 4 + 2].z += top[i] * v;
    parts[i * 4 + 3].z += top[i] * 1.12 * v;
  }
}

/** Buyum qaysi harakatni bilsa: o'zinikini, bo'lmasa umumiysini. */
const move = (k: ThingKind, a: Act): Move => SPECS[k].moves?.[a] ?? MOVES[a];
const REST_S = 2.1;

/** `from` — necha px o'ngdan kiradi; 0 — joyida turibdi. */
export function thing(kind: ThingKind, from: number): Life {
  const spec = SPECS[kind], seats = SEATS[kind], n = seats.length;
  const place = { x: 0, y: 0, scale: 1, alpha: 1 }, mats = new Float32Array(n * 12);
  const parts: Part[] = seats.map(() => ({ x: 0, y: 0, z: 0, grow: 1, a: 0, m: null }));
  let t = from ? 0 : WAIT_S + spec.enter, idle = 0, next = 0, lastReact = -9, gaze = 0, gazeTo = 0, gazeAt = 0;
  let doing: { act: Act; u: number; side: number }[] = [], held = 0;

  return {
    mats, place,
    get busy() { return doing.length > 0 || t < WAIT_S + spec.enter; },
    step(dt, box) {
      t += dt;
      const e = from ? clamp((t - WAIT_S) / spec.enter, 0, 1) : 1;
      const all = doing.map((d) => ({ ...d, u: d.u + dt / ACT_S[d.act] }));
      doing = all.filter((d) => d.u < 1);
      for (const d of all) if (d.u >= 1) held += spec.leaves?.[d.act]?.(d.side) ?? 0;
      if (doing.length || e < 1) idle = 0;
      else if ((idle += dt) > REST_S) { doing = [{ act: spec.acts[next], u: 0, side: 0 }]; next = (next + 1) % spec.acts.length; }
      if (t > gazeAt) gazeTo = 0;
      gaze += (gazeTo - gaze) * (1 - exp(-dt * 4));

      const p: Pose = {
        x: 0, z: spec.bob * sin(t * 1.5 + 0.4),
        yaw: spec.sway * sin(t * spec.rate - 0.35) + (spec.spin ?? 0) * t + 0.34 * gaze, pitch: (spec.lean ?? 0) + 0.05 * sin(t * 1.1 + 1), roll: 0.035 * sin(t * 0.8), grow: 1,
      };
      for (const q of parts) Object.assign(q, { x: 0, y: 0, z: 0, grow: 1, a: held, m: null });
      Object.assign(place, { x: 0, y: 0, scale: 1, alpha: 1 });
      spec.alive?.(t, parts);
      for (const d of doing) move(kind, d.act)(d.u, p, parts, d.side);
      if (e < 1) spec.come(e, p, parts, place, from, box);
      spec.finish?.(t, parts);
      write(mats, seats, parts, p);
    },
    poke(to) {
      gazeTo = to;
      gazeAt = t + GAZE_S;
      if (t < WAIT_S + spec.enter || t - lastReact < REACT_GAP_S) return;
      doing = [...doing, { act: spec.react, u: 0, side: to }];
      lastReact = t;
    },
    hello() { idle = Math.max(idle, REST_S - 0.4); },
  };
}

/** Matritsalar: qismning modeldagi joyi → o'z burilishi va siljishi → butun buyumning holati. */
function write(mats: Float32Array, seats: readonly (readonly number[])[], parts: Part[], p: Pose): void {
  const rows = basis(p.yaw, p.pitch, p.roll), at = [p.x, 0, p.z], s = new Array<number>(9);
  seats.forEach((seat, i) => {
    const q = parts[i], h = q.grow * seat[12];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) s[r * 3 + k] = q.m ? q.m[r][0] * seat[k] + q.m[r][1] * seat[3 + k] + q.m[r][2] * seat[6 + k] : seat[r * 3 + k];
    const w = [seat[9] + q.x - h * s[1], seat[10] + q.y - h * s[4], seat[11] + q.z - h * s[7]];
    for (let r = 0; r < 3; r++) {
      const m = rows[r], o = i * 12 + r * 4;
      for (let k = 0; k < 3; k++) mats[o + k] = (m[0] * s[k] + m[1] * s[3 + k] + m[2] * s[6 + k]) * q.grow * p.grow;
      mats[o + 3] = (m[0] * w[0] + m[1] * w[1] + m[2] * w[2]) * p.grow + at[r];
    }
  });
}
