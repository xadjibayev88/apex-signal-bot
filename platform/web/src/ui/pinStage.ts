// PIN sahnasi (egasi 2026-12-26, Instagram namunasi): shisha domino toshlari bir canvasda.
// Har raqamda toshga yorug' munchoq tushadi va shar orqaga tortiladi; oxirgi raqamda shar birinchi toshni uradi, qator yiqiladi.
// To'g'ri kod — toshlar ketma-ket yashil bo'ladi, xato — qizarib silkinadi va qayta turadi. Harakat bo'lmasa kadr chizilmaydi.
import { fall, hitGap, landAt, restAt, STEP, TILE_D, TILE_H } from '../engine/domino';
import type { Skin } from '../engine/theme';
import { haptic } from '../engine/tgui';
import { uiSound, warmPinSound, type UiSound } from '../engine/uisound';
import { BOYI, BURCHAK, ENI, LANGAR, QATOR, TOSH, TOSH_PX, YIQIL, YIQIL_PX, type Kadr } from './pinKadr';

export interface PinStage {
  /** Nechta raqam terilgan. */
  count(k: number): void;
  /** Oxirgi raqam terildi: shar uriladi, natija hali noma'lum. */
  strike(): void;
  /** Yashil to'lqin tugagach hal bo'ladi. */
  ok(): Promise<void>;
  /** `red` — toshlar qizargan payt; toshlar qayta tura boshlagach hal bo'ladi. */
  bad(red: () => void): Promise<void>;
  skin(s: Skin): void;
  resize(): void;
  destroy(): void;
}

const HIT = 9;            // shar toshga tegadigan burchak
const HOLD = [-28, -44];  // shar qanchaga tortilgan: raqam yo'q → hammasi terilgan
const BALL_MS = 170;
const RISE_MS = 430;
const DROP_MS = 170;
const RAD = Math.PI / 180;
const BALL_R = 0.17;
const ROPE = 1.15;
const PIVOT = [-(TILE_D + BALL_R + ROPE * Math.sin(HIT * RAD)), 2.2] as const;
const POST = -1.72;
const BEAD = [-0.206, 0.798] as const; // tosh ichidagi munchoqning ko'rinadigan joyi
const PITCH = [0.92, 1, 1.08, 1.17, 1.26, 1.36];

const LOOK = {
  dark: { film: 'rgba(214,228,255,.10)', side: 'rgba(8,8,44,.55)', rim: 'rgba(226,238,255,.42)', track: 'rgba(255,255,255,.15)', shade: '2,2,22', shadeA: 0.5, tube: ['rgba(120,134,255,.42)', 'rgba(206,222,255,.62)', 'rgba(255,255,255,.95)'], rope: 'rgba(232,240,255,.8)' },
  light: { film: 'rgba(255,255,255,.34)', side: 'rgba(104,108,220,.24)', rim: 'rgba(255,255,255,.95)', track: 'rgba(66,72,190,.16)', shade: '52,54,150', shadeA: 0.26, tube: ['rgba(104,100,224,.46)', 'rgba(196,204,255,.9)', 'rgba(255,255,255,1)'], rope: 'rgba(70,74,170,.75)' },
} as const;
const GLOW = { yo: ['#22D8D0', '#3F9BFF', '#8A6BFF'], ok: ['#2FE0A4', '#18C08A', '#5BF0BE'], bad: ['#FF6F92', '#F0446F', '#FF9DB4'] } as const;
type Tone = keyof typeof GLOW;

const cache = new Map<string, Promise<HTMLImageElement | null>>();
function load(name: string): Promise<HTMLImageElement | null> {
  let p = cache.get(name);
  if (!p) {
    p = new Promise((done) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => im.decode().then(() => done(im), () => done(im));
      im.onerror = () => { cache.delete(name); done(null); }; // internet uzilgan: keyingi ochilishda qayta urinadi
      im.src = `./ui/pin/${name}.webp`;
    });
    cache.set(name, p);
  }
  return p;
}
const fileOf = (s: Skin) => (s === 'dark' ? 'tun' : 'kun');
/** Rasm va tovushlarni oldindan olib qo'yish (PIN ekrani ochilishidan oldin). */
export function warmPin(s: Skin): void { warmPinSound(); void load(`tosh-${fileOf(s)}`); void load(`yiqil-${fileOf(s)}`); }

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const out3 = (p: number) => 1 - (1 - clamp(p)) ** 3;
const io = (p: number) => { const q = clamp(p); return q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2; };
const wait = (ms: number) => new Promise<void>((r) => { window.setTimeout(r, Math.max(0, ms)); });
const nearest = (deg: number) => { let b = 0; for (let i = 1; i < BURCHAK.length; i++) if (Math.abs(BURCHAK[i] - deg) < Math.abs(BURCHAK[b] - deg)) b = i; return b; };

/** Oxirgi raqamdagi tovushlar: shar, har bir tosh va oxirgisining yotishi. «Kam harakat»da toshlar yiqilmaydi — bitta zarba. */
export function hitSounds(n: number, calm: boolean): [UiSound, { rate?: number; delay?: number }][] {
  if (calm) return [['stone', {}]];
  const row = Array.from({ length: n - 1 }, (_, i): [UiSound, { rate: number; delay: number }] => ['stone', { rate: PITCH[i], delay: BALL_MS + (i + 1) * hitGap(n) }]);
  return [['strike', { delay: BALL_MS }], ...row, ['rest', { delay: BALL_MS + landAt(n) }]];
}

export function pinStage(cv: HTMLCanvasElement, n: number, skin0: Skin, calm: boolean): PinStage {
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  let skin = skin0;
  let stones: HTMLImageElement | null = null;
  let sheet: HTMLImageElement | null = null;
  let W = 0, Hpx = 0, dpr = 1, u = 1, ox = 0, oy = 0;
  let raf = 0, dead = false, born = 0;

  // 'up' — tik; 'fall' — yiqilyapti yoki yotibdi (vaqt — since); 'rise' — qayta turyapti
  let phase: 'up' | 'fall' | 'rise' = 'up';
  let since = 0;
  let count = 0;
  const lit = new Array<number>(n).fill(0);
  const dropAt = new Array<number>(n).fill(-1e9);
  const tint = new Array<number>(n).fill(0);
  let tone: Tone = 'yo';
  let toneAt = Infinity;
  let shakeAt = -1e9;
  let ball: number = HOLD[0], ballV = 0, ballFrom: number = HOLD[0];
  let line = 0;
  let hits = 0;
  let last = 0;

  const land = BALL_MS + landAt(n);
  const at = (x: number, y: number, z: number): [number, number] => [ox + (x * QATOR[0] + y * ENI[0]) * u, oy - (x * QATOR[1] + y * ENI[1] + z * BOYI) * u];

  const blob = document.createElement('canvas');
  blob.width = blob.height = 64;
  const bg = blob.getContext('2d') as CanvasRenderingContext2D;
  const paintBlob = () => {
    const r = bg.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${LOOK[skin].shade},1)`); r.addColorStop(0.45, `rgba(${LOOK[skin].shade},.62)`); r.addColorStop(1, `rgba(${LOOK[skin].shade},0)`);
    bg.clearRect(0, 0, 64, 64); bg.fillStyle = r; bg.fillRect(0, 0, 64, 64);
  };

  function resize(): void {
    const b = cv.getBoundingClientRect();
    const w = cv.offsetWidth || b.width, h = cv.offsetHeight || b.height;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, document.documentElement.classList.contains('lite') ? 2 : 3);
    W = w; Hpx = h;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const end = (n - 1) * STEP;
    const L = (POST + 0.12) * QATOR[0] - 0.62, R = (end + TILE_H) * QATOR[0] + 0.5;
    const B = POST * QATOR[1] - 0.2, T = end * QATOR[1] + TILE_H * BOYI + 0.42;
    u = Math.min(W / (R - L), Hpx / (T - B));
    ox = (W - (R - L) * u) / 2 - L * u; oy = (Hpx + (T + B) * u) / 2;
    wake();
  }

  function rail(now: number): void {
    const k = LOOK[skin], x0 = POST - 0.42, x1 = (n - 1) * STEP + TILE_H + 0.3;
    g.save();
    g.transform(QATOR[0] * u, -QATOR[1] * u, ENI[0] * u, -ENI[1] * u, ox, oy);
    const slab = () => { g.beginPath(); g.roundRect(x0, -0.6, x1 - x0, 1.2, 0.54); };
    g.save(); g.transform(1, 0, 0, 1, -0.05, -0.068); slab(); g.fillStyle = k.side; g.fill(); g.restore();
    slab(); g.fillStyle = k.film; g.fill();
    const rim = g.createLinearGradient(0, -0.62, 0, 0.62); rim.addColorStop(0, k.rim); rim.addColorStop(0.5, 'rgba(255,255,255,.12)'); rim.addColorStop(1, k.rim);
    g.strokeStyle = rim; g.lineWidth = 1.3 / u; g.stroke();
    // Yo'l chizig'i: terilgan raqamlar bilan birga to'lib boradi
    const a = 0.12, z = x1 - 0.42;
    g.lineCap = 'round'; g.lineWidth = 0.085; g.strokeStyle = k.track; g.beginPath(); g.moveTo(a, 0); g.lineTo(z, 0); g.stroke();
    if (line > 0.004) {
      const col = GLOW[tone], q = g.createLinearGradient(a, 0, z, 0); col.forEach((c, i) => q.addColorStop(i / 2, c));
      g.strokeStyle = q; g.beginPath(); g.moveTo(a, 0); g.lineTo(a + (z - a) * line, 0); g.stroke();
      g.globalAlpha = 0.22; g.lineWidth = 0.3; g.stroke(); g.globalAlpha = 1;
    }
    // Server javobini kutish: yo'lakda yorug'lik yuradi
    if (phase === 'fall' && tone === 'yo' && now - since > land + 260 && !calm) {
      const p = ((now - since - land - 260) % 900) / 900, c = a + (z - a) * io(p);
      g.globalAlpha = Math.sin(Math.PI * p); g.lineWidth = 0.12; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(c - 0.3, 0); g.lineTo(c + 0.3, 0); g.stroke(); g.globalAlpha = 1;
    }
    g.restore();
  }

  function shadow(i: number, deg: number): void {
    const s = Math.sin(deg * RAD), x = i * STEP;
    g.save();
    g.transform(QATOR[0] * u, -QATOR[1] * u, ENI[0] * u, -ENI[1] * u, ox, oy);
    g.globalAlpha = LOOK[skin].shadeA * (1 - 0.15 * s);
    g.drawImage(blob, x - TILE_D - 0.24, -0.78, 1.16 + s * (TILE_H - 0.52), 1.5);
    g.restore();
  }

  function put(im: HTMLImageElement, k: Kadr, px: number, x: number, y: number, a: number, sy = 1): void {
    if (a <= 0.004) return;
    const s = u / px;
    const X = x - LANGAR[0] * u + k[4] * s, Y = -LANGAR[1] * u + k[5] * s;
    g.globalAlpha = a;
    if (sy === 1) g.drawImage(im, k[0], k[1], k[2], k[3], X, y + Y, k[2] * s, k[3] * s);
    else { g.save(); g.translate(x, y); g.scale(2 - sy, sy); g.drawImage(im, k[0], k[1], k[2], k[3], X - x, Y, k[2] * s, k[3] * s); g.restore(); }
    g.globalAlpha = 1;
  }

  function stone(i: number, deg: number, now: number, show: number): void {
    const [x, y] = at(i * STEP, 0, 0);
    if (deg < 1.2 || !sheet) {
      if (!stones) return;
      const d = now - dropAt[i] - DROP_MS;
      const sy = d > 0 && d < 340 && !calm ? 1 - 0.075 * Math.exp(-d / 95) * Math.sin((d / 340) * Math.PI * 3.2) : 1;
      if (tint[i] > 0.004) { // harakatsiz rejim: tosh joyida turib rang oladi
        put(stones, TOSH[1], TOSH_PX, x, y, show * (1 - tint[i]));
        put(stones, TOSH[(tone === 'ok' ? 2 : 4) + (i === n - 1 ? 1 : 0)], TOSH_PX, x, y, show * tint[i]);
        return;
      }
      put(stones, TOSH[0], TOSH_PX, x, y, show * (1 - lit[i]), sy);
      put(stones, TOSH[1], TOSH_PX, x, y, show * lit[i], sy);
      return;
    }
    const f = nearest(deg);
    put(sheet, YIQIL[f], YIQIL_PX, x, y, show * (1 - tint[i]));
    if (tint[i] > 0 && stones) put(stones, TOSH[(tone === 'ok' ? 2 : 4) + (deg > 85 ? 1 : 0)], TOSH_PX, x, y, show * tint[i]);
  }

  function bead(i: number, now: number): void {
    const p = (now - dropAt[i]) / DROP_MS;
    if (p < 0 || p >= 1) return;
    const [x, y] = at(i * STEP, 0, 0);
    const cx = x + BEAD[0] * u, cy = y - (BEAD[1] + 1.12 * (1 - p * p)) * u, r = 0.15 * u, k = 1 + 0.32 * p;
    g.save(); g.translate(cx, cy); g.scale(1 / Math.sqrt(k), k); g.globalAlpha = clamp(p * 5);
    const q = g.createRadialGradient(-r * 0.34, -r * 0.42, r * 0.06, 0, 0, r); q.addColorStop(0, '#fff'); q.addColorStop(0.3, '#A9A4FF'); q.addColorStop(0.62, '#5E6BFA'); q.addColorStop(1, '#4FD0FF');
    g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.restore();
  }

  function hammer(show: number): void {
    const k = LOOK[skin], foot = at(POST, 0, 0), top = at(POST, 0, 1.98), arm = at(PIVOT[0], 0, PIVOT[1]);
    const a = ball * RAD, b = at(PIVOT[0] + ROPE * Math.sin(a), 0, PIVOT[1] - ROPE * Math.cos(a)), r = BALL_R * BOYI * u * 1.04;
    g.save(); g.globalAlpha = show; g.lineCap = 'round'; g.lineJoin = 'round';
    // asos: shisha disk
    g.save(); g.transform(QATOR[0] * u, -QATOR[1] * u, ENI[0] * u, -ENI[1] * u, ox, oy);
    g.beginPath(); g.arc(POST, 0, 0.2, 0, Math.PI * 2); g.fillStyle = k.tube[1]; g.fill(); g.lineWidth = 1.2 / u; g.strokeStyle = k.tube[2]; g.stroke(); g.restore();
    const path = () => { g.beginPath(); g.moveTo(...foot); g.arcTo(...top, ...arm, u * 0.17); g.lineTo(...arm); };
    path(); g.lineWidth = Math.max(4.6, u * 0.082); g.strokeStyle = k.tube[0]; g.stroke();
    path(); g.lineWidth = Math.max(3, u * 0.054); g.strokeStyle = k.tube[1]; g.stroke();
    g.save(); g.translate(-0.7, -0.5); path(); g.lineWidth = 1.1; g.strokeStyle = k.tube[2]; g.stroke(); g.restore();
    g.beginPath(); g.moveTo(...arm); g.lineTo(...b); g.lineWidth = 1.2; g.strokeStyle = k.rope; g.stroke();
    g.beginPath(); g.arc(arm[0], arm[1], Math.max(2.6, u * 0.045), 0, Math.PI * 2); g.fillStyle = k.tube[2]; g.fill();
    // shar: silliq xrom
    const q = g.createRadialGradient(b[0] - r * 0.3, b[1] - r * 0.45, r * 0.08, b[0], b[1], r);
    q.addColorStop(0, '#fff'); q.addColorStop(0.22, '#E8F4FF'); q.addColorStop(0.5, '#8FB4FF'); q.addColorStop(0.74, '#5A56DC'); q.addColorStop(0.9, '#2E2A8C'); q.addColorStop(1, '#8FE6FF');
    g.beginPath(); g.arc(b[0], b[1], r, 0, Math.PI * 2); g.fillStyle = q; g.fill();
    g.beginPath(); g.ellipse(b[0] - r * 0.26, b[1] - r * 0.46, r * 0.36, r * 0.2, -0.5, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill();
    g.restore();
  }

  function frame(now: number): void {
    raf = 0;
    if (dead || !W) return;
    const dt = Math.min(34, now - (last || now)); last = now;
    let busy = false;
    // burchaklar
    let deg: number[];
    if (phase === 'fall') {
      const t = now - since - BALL_MS;
      deg = calm ? new Array<number>(n).fill(0) : fall(n, t);
      if (now - since < land + 1500 || (tone === 'yo' && !calm)) busy = true;
      const h = t < 0 ? 0 : Math.min(n, 1 + Math.floor(t / hitGap(n)));
      if (h > hits && !calm) { hits = h; haptic('light'); }
    } else if (phase === 'rise') {
      const p = (now - since) / RISE_MS;
      deg = fall(n, landAt(n) * (1 - io(p)));
      busy = true;
      if (p >= 1) { phase = 'up'; since = now; tone = 'yo'; toneAt = Infinity; tint.fill(0); for (let i = 0; i < n; i++) dropAt[i] = i < count ? now - DROP_MS - 400 : -1e9; }
    } else deg = new Array<number>(n).fill(0);
    // rang to'lqini
    if (tone !== 'yo') for (let i = 0; i < n; i++) {
      const into = clamp((now - toneAt - i * (tone === 'ok' ? 42 : 12)) / 150);
      tint[i] = phase === 'rise' ? Math.min(tint[i], 1 - clamp((now - since) / (RISE_MS * 0.42))) : into;
      if (into < 1) busy = true;
    }
    // munchoq va yo'l chizig'i
    const full = phase === 'fall' || (phase === 'rise' && now - since < RISE_MS * 0.5);
    for (let i = 0; i < n; i++) {
      const want = full || (i < count && now - dropAt[i] >= DROP_MS * 0.9) ? 1 : 0;
      const d = want - lit[i];
      if (Math.abs(d) > 0.01) { lit[i] += d * (1 - Math.exp(-dt / (want ? 26 : 60))); busy = true; } else lit[i] = want;
      if (now - dropAt[i] < DROP_MS + 340) busy = true;
    }
    const to = phase === 'fall' ? 1 : phase === 'rise' ? 0 : count / n;
    if (Math.abs(to - line) > 0.002) { line += (to - line) * (1 - Math.exp(-dt / 85)); busy = true; } else line = to;
    // shar
    if (phase === 'fall' && !calm) {
      const t = now - since;
      if (t < BALL_MS) ball = ballFrom * Math.cos((t / BALL_MS) * Math.acos(-HIT / Math.abs(ballFrom)));
      else { const q = t - BALL_MS; ball = HIT * Math.cos((q / 640) * Math.PI * 2) * Math.exp(-q / 460); }
      ballV = 0;
    } else {
      const goal = HOLD[0] + (HOLD[1] - HOLD[0]) * (phase === 'rise' ? 0 : count / n), s = dt / 1000;
      ballV += ((goal - ball) * 210 - ballV * 17) * s; ball += ballV * s;
      if (Math.abs(goal - ball) > 0.05 || Math.abs(ballV) > 0.4) busy = true; else { ball = goal; ballV = 0; }
    }
    const show = calm ? 1 : out3((now - born) / 260);
    if (show < 1) busy = true;
    const sh = (now - shakeAt) / 400, dx = sh >= 0 && sh < 1 && !calm ? Math.sin(sh * Math.PI * 6) * (1 - sh) * 8 : 0;
    if (sh < 1) busy = true;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, Hpx);
    if (stones) {
      if (dx) g.translate(dx, 0);
      g.globalAlpha = show; rail(now); g.globalAlpha = 1;
      for (let i = 0; i < n; i++) shadow(i, deg[i]);
      for (let i = n - 1; i >= 0; i--) { stone(i, deg[i], now, show); if (phase === 'up') bead(i, now); }
      hammer(show);
    }
    if (busy) wake(); else last = 0;
  }
  function wake(): void { if (!raf && !dead) raf = requestAnimationFrame(frame); }

  async function art(first: boolean): Promise<void> {
    const f = fileOf(skin);
    const small = load(`tosh-${f}`), big = load(`yiqil-${f}`);
    const a = await small;
    // Ikkala varaq ham darhol tayyor bo'lsa (kesh) toshlar yotgan joyidan turib chiqadi, bo'lmasa — yumshoq paydo bo'ladi
    const b = await Promise.race([big, wait(first && !calm ? 160 : 0).then(() => null)]);
    if (dead || f !== fileOf(skin)) return;
    stones = a;
    if (b) sheet = b;
    if (first) { born = performance.now(); if (sheet && !calm && phase === 'up') { phase = 'rise'; since = born; } }
    wake();
    const late = await big;
    if (!dead && f === fileOf(skin) && late) { sheet = late; wake(); }
  }

  warmPinSound();
  paintBlob();
  resize();
  void art(true);

  const down = () => wait(calm ? 40 : since + land - 30 - performance.now());
  const go = () => {
    if (phase === 'fall') return;
    phase = 'fall'; since = performance.now(); ballFrom = Math.min(ball, -14); hits = 0; tone = 'yo'; toneAt = Infinity; tint.fill(0); count = n;
    for (const [kind, o] of hitSounds(n, calm)) uiSound(kind, o);
    wake();
  };

  return {
    count(k) {
      const now = performance.now();
      if (phase === 'up') for (let i = count; i < k; i++) dropAt[i] = calm ? now - DROP_MS : now;
      if (k < count) for (let i = k; i < count; i++) dropAt[i] = -1e9;
      count = k;
      wake();
    },
    strike: go,
    async ok() {
      go();
      await down();
      if (dead) return;
      tone = 'ok'; toneAt = performance.now(); wake();
      await wait((n - 1) * 42 + 170);
    },
    async bad(red) {
      go();
      await down();
      if (dead) return;
      tone = 'bad'; toneAt = performance.now(); shakeAt = toneAt + 40; red(); wake();
      await wait(calm ? 700 : 520);
      if (dead) return;
      count = 0; phase = calm ? 'up' : 'rise'; since = performance.now();
      if (calm) { tone = 'yo'; toneAt = Infinity; tint.fill(0); lit.fill(0); dropAt.fill(-1e9); }
      wake();
    },
    skin(s) { if (s === skin) return; skin = s; paintBlob(); void art(false); },
    resize,
    destroy() { dead = true; cancelAnimationFrame(raf); },
  };
}

/** Zarba boshlanganidan toshlar tinchiguncha (sinov va kutish yozuvi uchun). */
export const settleMs = (n: number): number => BALL_MS + restAt(n);
