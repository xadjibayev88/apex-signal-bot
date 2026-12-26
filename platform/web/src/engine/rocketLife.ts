// Raketaning hayoti (egasi 2026-12-26): ekran chetidan aylanib uchib kiradi, joyida muallaq tebranadi, vaqti-vaqti bilan tepaga
// sakraydi. Dvigatelidan shisha pufakchalar chiqadi: har biri alohida zarra, raketa burilsa ortidan egri iz qoladi.
// O'qlar: x o'ngga, z tepaga, −y tomoshabin tomonda. Modelning burni −y da (tools/shisha/jon/raketa.py).
import { GAZE_S, REACT_GAP_S, WAIT_S, clamp, smooth, track, type Life } from './life';

export const PUFFS = 8;
/** Rasm qutisining tomoniga necha birlik sig'adi (ui/beastPaint.ts shuni ishlatadi). */
export const SPAN = 2.08;
/** Tuval chetining markazdan uzoqligi (birlik): pufakcha undan oldin erib ketadi. */
const EDGE = (SPAN * 1.56) / 2;
export const MIDDLE = { x: -0.08, z: -0.2 };
const ENTER_S = 1.45;
const FOLLOW = 11;
const NOZZLE = 0.9;
const BALL = 0.16;                       // modeldagi shar radiusi
const TINT = (i: number): number => -0.8 + (1.6 * i) / (PUFFS - 1); // sharning modeldagi o'rni: rangi shundan
const TILT = 0.5;
const LAUNCH_S = 1.02;                   // kirish muvaffaqiyatli: shu paytgacha markazda turadi, keyin ko'tariladi

type Act = 'boost' | 'look' | 'wag';
const ACT_S: Record<Act, number> = { boost: 1.9, look: 2.2, wag: 1.3 };
const ACTS: readonly Act[] = ['look', 'boost', 'wag'];
const REST_S = 1.9;

/** Holat: o'rni, ekran tekisligidagi egilishi, tomoshabinga egilishi, o'z o'qi atrofida aylanishi, cho'zilishi, dvigatel kuchi. */
interface Pose { x: number; z: number; tilt: number; lean: number; spin: number; long: number; thrust: number }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number }

const { sin, cos, exp, PI, abs, max } = Math;

export function rocket(from: number): Life {
  const place = { x: 0, y: 0, scale: 1, alpha: 1 }, mats = new Float32Array((PUFFS + 1) * 12);
  const puffs: Puff[] = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, size: 0 }));
  let t = from ? 0 : WAIT_S + ENTER_S, now: Pose | null = null, act: Act | null = null, u = 0, turn = 0, next = 0, idle = from ? -0.5 : 0, lastReact = -9;
  let gaze = 0, gazeTo = 0, gazeAt = 0, gone = 0, count = 0, due = 0;
  const start = (a: Act) => { act = a; u = 0; };

  const want = (e: number): Pose => {
    const p: Pose = { x: 0.055 * sin(t * 0.9), z: 0.085 * sin(t * 1.7 + 0.6), tilt: TILT + 0.09 * sin(t * 0.9 + 0.8) + 0.12 * gaze, lean: 0.17 + 0.08 * sin(t * 1.3), spin: 0.34 * sin(t * 0.55) - 0.16 + 0.3 * gaze, long: 0.012 * sin(t * 1.7 + 2), thrust: 1 };
    if (act === 'boost') { // cho'kadi, o'z o'qi atrofida aylanib tepaga sakraydi, sekin qaytib tushadi
      const up = track(u, [0, 0], [0.16, -0.32], [0.46, 1], [0.62, 0.92], [0.92, -0.08], [1, 0]);
      p.x += 0.12 * up; p.z += 0.23 * up;
      p.long += track(u, [0, 0], [0.15, -0.08], [0.32, 0.11], [0.62, 0], [1, 0]);
      p.spin += 2 * PI * smooth(0.16, 0.86, u);
      p.thrust += track(u, [0, 0], [0.14, 0.3], [0.24, 2.2], [0.5, 1.2], [0.7, -0.35], [0.88, 0.5], [1, 0]);
    } else if (act === 'look') { // burnini tomoshabinga engashtirib qaraydi
      const a = track(u, [0, 0], [0.26, 1], [0.58, 0.9], [0.8, -0.18], [1, 0]);
      p.lean += 0.42 * a; p.tilt -= 0.24 * a; p.spin += 0.5 * a; p.z -= 0.05 * a;
    } else if (act === 'wag') {
      const a = sin(u * PI) ** 0.7;
      p.tilt += 0.17 * a * sin(u * 3 * 2 * PI); p.x += 0.03 * a * sin(u * 3 * 2 * PI + 0.7); p.thrust += 0.5 * a;
    }
    if (e < 1) { // chapga-tepaga qarab uchadi, tormozlab tikkalanadi, o'ngga engashib joylashadi
      const k = smooth(0.18, 0.86, e);
      p.tilt = -1.2 + (p.tilt + 1.2) * k + 0.18 * sin(PI * smooth(0.62, 1, e));
      p.spin -= 2 * PI * (1 - smooth(0.05, 0.92, e));
      p.long += 0.07 * (1 - smooth(0.2, 0.6, e));
      p.thrust += 1.9 * (1 - smooth(0.5, 0.9, e));
    }
    if (gone > 0) { // markazda cho'kib kuch yig'adi va ekrandan chiqib ketadi
      const calm = smooth(0.2, 0.75, gone), go = smooth(LAUNCH_S, LAUNCH_S + 0.3, gone), low = smooth(LAUNCH_S - 0.26, LAUNCH_S - 0.04, gone) * (1 - go);
      p.tilt *= 1 - calm; p.lean *= 1 - 0.6 * calm; p.z -= 0.16 * low; p.long += 0.15 * go - 0.1 * low; p.thrust += 0.8 + 2.4 * go + 0.8 * low;
    }
    return p;
  };

  const step: Life['step'] = (dt, box, run) => {
    t += dt;
    gone = run ? gone + dt : 0;
    const e = from ? clamp((t - WAIT_S) / ENTER_S, 0, 1) : 1, left = (1 - e) ** 2.5;
    if (act) { u += dt / ACT_S[act]; if (u >= 1) { act = null; idle = 0; } } else if (e === 1 && !run && (idle += dt) > REST_S) { start(ACTS[next]); next = (next + 1) % ACTS.length; }
    if (t > gazeAt) gazeTo = 0;
    gaze += (gazeTo - gaze) * (1 - exp(-dt * 5));

    const w = want(e), k = 1 - exp(-dt * FOLLOW), was = now;
    // To'liq aylanish oxirida burchak 0 dan qayta boshlanadi: eng yaqin yo'l bilan ergashadi
    if (now) while (now.spin - w.spin > PI) now.spin -= 2 * PI;
    if (now) while (w.spin - now.spin > PI) now.spin += 2 * PI;
    const p: Pose = now && e > 0 ? { x: now.x + (w.x - now.x) * k, z: now.z + (w.z - now.z) * k, tilt: now.tilt + (w.tilt - now.tilt) * k, lean: now.lean + (w.lean - now.lean) * k, spin: now.spin + (w.spin - now.spin) * k, long: now.long + (w.long - now.long) * k, thrust: now.thrust + (w.thrust - now.thrust) * k } : w;

    const fly = gone > LAUNCH_S ? ((gone - LAUNCH_S) / 0.7) ** 2.2 : 0, px = place.x, py = place.y;
    place.x = from * left;
    place.y = box * (0.42 * left - 0.13 * sin(PI * (1 - left)) * (1 - e)) - box * 3.4 * fly;
    place.scale = 1 - 0.24 * left;
    place.alpha = from ? smooth(0, 0.14, e) : 1;

    // Tana: cho'zilish → o'z o'qi → tikka → tomoshabinga → yonga
    const [ca, sa, cl, sl, cs, ss] = [cos(p.tilt), sin(p.tilt), cos(p.lean), sin(p.lean), cos(p.spin), sin(p.spin)], fat = 1 - p.long * 0.45, tall = 1 + p.long;
    // model (x, y, z): o'qi y; burni −y → tepaga
    const col = (x: number, y: number, z: number): [number, number, number] => {
      const X = (x * cs + z * ss) * fat, Z = (-x * ss + z * cs) * fat, Y = y * tall; // o'z o'qi atrofida
      const a = X, b = Z, c = -Y;                                                    // tikkalash: burni z ga
      const b2 = b * cl - c * sl, c2 = b * sl + c * cl;                              // tomoshabinga
      return [a * ca + c2 * sa, b2, -a * sa + c2 * ca];                              // yonga
    };
    const [cx, cy, cz] = [col(1, 0, 0), col(0, 1, 0), col(0, 0, 1)];
    for (let r = 0; r < 3; r++) { mats[r * 4] = cx[r]; mats[r * 4 + 1] = cy[r]; mats[r * 4 + 2] = cz[r]; }
    mats[3] = p.x; mats[7] = 0; mats[11] = p.z;

    // Pufakchalar: soplodan chiqadi, havoda sekinlashadi, kattalashib keyin eriydi
    const unit = SPAN / box, sx = (place.x - px) * unit * (now ? 1 : 0), sz = -(place.y - py) * unit * (now ? 1 : 0); // tuval siljisa zarra o'rnida qoladi
    const vx = was && dt ? (p.x - was.x) / dt : 0, vz = was && dt ? (p.z - was.z) / dt : 0, power = max(0.25, p.thrust);
    due -= dt * power ** 0.6;
    if (due <= 0 && (from === 0 || e > 0.02)) {
      due = max(due + 0.2, 0);
      const q = puffs[count % PUFFS], h = (n: number) => { const s = sin((count + 1) * n) * 43758.5; return (s - Math.floor(s)) * 2 - 1; }, sp = 1.25 * power;
      Object.assign(q, { x: p.x + cy[0] * NOZZLE + 0.03 * h(12.9), y: cy[1] * NOZZLE, z: p.z + cy[2] * NOZZLE, vx: cy[0] * sp + vx * 0.5 + 0.1 * h(78.2), vy: cy[1] * sp, vz: cy[2] * sp + vz * 0.5 + 0.06 * h(37.7), age: 0, life: 1.05 / power ** 0.35, size: 0.155 + 0.03 * h(4.1) });
      count++;
    }
    puffs.forEach((q, i) => {
      q.age += dt;
      const slow = exp(-dt * (0.6 + power * 0.5)), a = clamp(q.age / q.life, 0, 1);
      q.vx *= slow; q.vy *= slow; q.vz *= slow;
      q.x += q.vx * dt - sx; q.y += q.vy * dt; q.z += q.vz * dt - sz;
      const rim = max(abs(q.x - MIDDLE.x), abs(q.z - MIDDLE.z));
      const size = (q.size * smooth(0, 0.2, a) * (1 - a) ** 0.62 * (1 - smooth(EDGE - 0.42, EDGE - 0.14, rim))) / BALL, o = (i + 1) * 12;
      mats.fill(0, o, o + 12);
      mats[o] = mats[o + 5] = mats[o + 10] = size;
      mats[o + 3] = q.x; mats[o + 7] = q.y - TINT(i) * size; mats[o + 11] = q.z;
    });
    now = p;
    turn = power;
  };

  if (!from) for (let i = 0; i < 40; i++) step(0.05, 176, false); // pufakchalar oqimi boshidan to'la
  return {
    mats, place, step,
    get glow() { return turn * (0.85 + 0.15 * sin(t * 31)); },
    get busy() { return !!act || gone > 0 || t < WAIT_S + ENTER_S || turn > 1.2; },
    poke(to) {
      gazeTo = to;
      gazeAt = t + GAZE_S;
      if (t < WAIT_S + ENTER_S || t - lastReact < REACT_GAP_S || gone) return;
      start('boost');
      lastReact = t;
    },
  };
}
