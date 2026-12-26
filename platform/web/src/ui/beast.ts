// Jonli buqa va ayiq sahnasi: bitta umumiy tuval, ekranda ko'ringan oxirgi jonivorga o'tadi. Ko'rinmasa — chizilmaydi.
// Ochilganda yugurib kiradi, keyin nafas oladi, dumini aylantiradi, navbat bilan yer tepadi, shox otadi (ACTS).
// O'sha oynada biror joy bosilsa — bir marta javob qaytaradi va boshini barmoq tomonga buradi.
import { currentSkin } from '../engine/theme';
import { ACT_S, REST_S, blend, idleAct, poseAt, type Act, type Pose } from '../engine/beastPose';
import { BeastPainter, OVER } from './beastPaint';
import type { BeastKind } from './beastRig';

const ENTER_S = 1.25;
const WAIT_S = 0.16;          // oyna ko'tarila boshlagach kiradi
const STRIDES: Record<BeastKind, number> = { bull: 3.4, bear: 2.3 };
const HELLO: Record<BeastKind, Act> = { bull: 'toss', bear: 'swipe' };
const REACT_GAP_S = 2.4;
const LEAVE_S = 0.95;         // kirish muvaffaqiyatli: oldinga yugurib chiqadi, to'xtab shox otadi
const FOLLOW = 17;            // holat yangisiga shu tezlikda yetib oladi (1/s)
const MAX_PX = 760;
/** Telefon kuchi o'lchab boriladi: kadr cho'zilsa avval o'lcham, keyin (tinch turganda) kadr soni kamayadi. */
const TIERS = [{ dpr: 3, rest: 10, move: 0 }, { dpr: 1.7, rest: 30, move: 0 }, { dpr: 1.3, rest: 45, move: 30 }] as const;
const SLOW_MS = 21;
const PROBE_FRAMES = 36;

interface Show {
  host: HTMLElement;
  kind: BeastKind;
  seen: boolean;
  /** Yugurib kirish qayerdan boshlanadi (px), 0 — joyida turibdi. */
  from: number;
  /** Shu sahnaning o'z vaqti, soniya. */
  t: number;
  pose: Pose | null;
  act: Act | null;
  u: number;
  lastReact: number;
  gaze: number;
  gazeTo: number;
  /** Kirish muvaffaqiyatli bo'lgach yugurib o'tgan vaqti (data-run). */
  gone: number;
  cheered: boolean;
  io: IntersectionObserver;
}

let painter: BeastPainter | null = null;
let shows: Show[] = [];
let now: Show | null = null;
/** Tuval hozir kimning o'rnida turibdi (ekrandan chiqib ketgan bo'lishi ham mumkin). */
let home: Show | null = null;
let raf = 0;
let last = 0;
let tick = 0;
let tier = 0;
let slow = 0;
let probe = 0;
let losses = 0;
let askAt = 0;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** Model, yorug'lik va shader oldindan tayyorlanadi: oyna ochilganda jonivor kutmasdan chiqadi. */
export async function warm(): Promise<void> {
  if (!painter) {
    const p = new BeastPainter();
    p.canvas.className = 'beast-gl';
    p.canvas.style.cssText = `position:absolute;left:${-(OVER - 1) * 50}%;top:${-(OVER - 1) * 50}%;width:${OVER * 100}%;height:${OVER * 100}%;max-width:none;pointer-events:none`;
    p.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); drop(); });
    painter = p;
  }
  const skin = currentSkin();
  const p = painter;
  await Promise.all([p.load('bull', skin), p.load('bear', skin)]);
  if (p !== painter || home) return;
  p.resize(96); // birinchi chizish sekin bo'ladi: uni ekranda emas, shu yerda o'tkazamiz
  for (const kind of ['bull', 'bear'] as const) p.draw(kind, skin, poseAt(kind, { t: 0, run: 0, stride: 0, act: null, u: 0 }));
}

export const ready = (kind: BeastKind): boolean => !!painter?.has(kind, currentSkin());

/** Video karta tuvalni tortib oldi: rasmlar o'z joyiga qaytadi, keyingi ochilishda qaytadan quriladi. */
function drop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  for (const s of shows) s.host.classList.remove('live');
  painter?.canvas.remove();
  painter = null;
  now = home = null;
  if (++losses < 5) window.setTimeout(revive, 400);
}

/** Tuval yo'qolgan bo'lsa (ilova fondan qaytdi) qaytadan quradi; shu paytgacha rasm turadi. */
function revive(): void {
  if (!painter && shows.length && !document.hidden) void warm().then(pick).catch(() => undefined);
}

/** `enter` — yugurib kirsin (faqat hammasi tayyor bo'lsa). Qaytaradi: to'xtatuvchi. */
export function show(host: HTMLElement, kind: BeastKind, enter: boolean): () => void {
  const io = new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; pick(); }, { rootMargin: '40px' });
  const s: Show = { host, kind, seen: true, from: enter ? Math.min(230, window.innerWidth - host.getBoundingClientRect().left + 30) : 0, t: 0, pose: null, act: null, u: 0, lastReact: -9, gaze: 0, gazeTo: 0, gone: 0, cheered: false, io };
  if (!enter) s.t = WAIT_S + ENTER_S;
  shows.push(s);
  io.observe(host);
  pick();
  revive();
  return () => {
    io.disconnect();
    shows = shows.filter((x) => x !== s);
    if (home === s) { home = null; painter?.canvas.remove(); }
    if (now === s) { now = null; pick(); }
  };
}

function pick(): void {
  const next = [...shows].reverse().find((s) => s.seen && s.host.isConnected) ?? null;
  now = next;
  if (now && painter && home !== now) {
    home?.host.classList.remove('live');
    home = now;
    home.host.append(painter.canvas);
  }
  wake();
}

function wake(): void {
  if (raf || !now || !painter || document.hidden) return;
  last = tick = performance.now();
  frame(last);
}

/** Kadrlar orasi doim uzun chiqsa bir pog'ona yengilroq chiziladi. */
function weigh(gap: number): void {
  if (gap > 120 || tier === TIERS.length - 1) return; // bir martalik to'xtash hisobga kirmaydi
  slow += gap;
  if (++probe < PROBE_FRAMES) return;
  if (slow / probe > SLOW_MS) tier++;
  slow = probe = 0;
}

function react(s: Show, act: Act): void {
  if (s.t < WAIT_S + ENTER_S || s.t - s.lastReact < REACT_GAP_S) return;
  s.act = act;
  s.u = 0;
  s.lastReact = s.t;
}

function frame(at: number): void {
  raf = 0;
  const s = now, p = painter;
  if (!s || !p || document.hidden) return;
  raf = requestAnimationFrame(frame);
  weigh(at - tick);
  tick = at;
  const { dpr, rest, move } = TIERS[tier], off = s.host.dataset.run !== undefined, moving = !!s.act || off || s.t < WAIT_S + ENTER_S;
  if (s.pose && at - last < (moving ? move : rest)) return;
  const dt = Math.min(0.05, (at - last) / 1000), skin = currentSkin();
  last = at;
  if (!p.has(s.kind, skin)) { // ko'rinish almashdi: yangi yorug'lik kelguncha oxirgi kadr turadi
    if (at >= askAt) { askAt = at + 4000; void p.load(s.kind, skin).then(() => { askAt = 0; }).catch(() => undefined); }
    return;
  }
  const box = s.host.clientWidth;
  if (!box) return;
  // Kirishdan keyin 1.5 barobar kattalashadi (ui/auth.css): o'shanda ham tiniq qolsin
  p.resize(Math.min(off && !tier ? 1100 : MAX_PX, Math.round(box * OVER * (off ? 1.5 : 1) * Math.min(window.devicePixelRatio || 1, dpr))));

  s.t += dt;
  const e = s.from ? clamp((s.t - WAIT_S) / ENTER_S, 0, 1) : 1, went = 1 - (1 - e) ** 2.2;
  s.gone = off ? s.gone + dt : 0;
  if (!off) s.cheered = false;
  else if (!s.cheered && s.gone > LEAVE_S * 0.8) { s.cheered = true; s.act = HELLO[s.kind]; s.u = 0; }
  const idle = s.t - WAIT_S - ENTER_S;
  if (s.act) { s.u += dt / ACT_S[s.act]; if (s.u >= 1) s.act = null; } else if (s.from && e > 0.84 && s.lastReact < 0) { s.act = HELLO[s.kind]; s.u = 0; s.lastReact = 0; }
  const own = s.act ? { act: s.act, u: s.u } : idle > ACT_S[HELLO[s.kind]] ? idleAct(s.kind, idle - (s.from ? ACT_S[HELLO[s.kind]] - REST_S * 0.4 : 0)) : { act: null, u: 0 };
  s.gaze += (s.gazeTo - s.gaze) * (1 - Math.exp(-dt * 5));
  const run = Math.max(off ? 1 - smooth(LEAVE_S * 0.7, LEAVE_S * 1.1, s.gone) : 0, 1 - smooth(0.60, 0.92, e));
  const want = poseAt(s.kind, { t: s.t, run, stride: went * STRIDES[s.kind] + Math.min(s.gone, LEAVE_S * 1.1) * 2.9, ...own, gaze: s.gaze, brake: s.from ? smooth(0.56, 0.78, e) * (1 - smooth(0.84, 1, e)) : 0 });
  s.pose = s.pose ? blend(s.pose, want, 1 - Math.exp(-dt * FOLLOW)) : want;
  p.draw(s.kind, skin, s.pose);

  const c = p.canvas.style, left = 1 - went;
  c.transform = left > 0.0005 ? `translate3d(${(s.from * left).toFixed(1)}px, ${(-box * 0.16 * left).toFixed(1)}px, 0) scale(${(1 - 0.2 * left).toFixed(3)})` : '';
  c.opacity = s.from ? String(smooth(0, 0.16, e)) : '';
  if (!s.host.classList.contains('live')) s.host.classList.add('live');
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { wake(); revive(); });
  document.addEventListener('pointerdown', (e) => {
    const s = now, t = e.target as Element | null;
    if (!s || !t?.closest) return;
    const same = s.host.closest('.sheet, .aur, .nx-card');
    if (!same?.contains(t)) return;
    const r = s.host.getBoundingClientRect();
    s.gazeTo = clamp((e.clientX - r.left - r.width / 2) / 160, -1, 1);
    window.setTimeout(() => { s.gazeTo = 0; }, 1500);
    react(s, HELLO[s.kind]);
  }, { passive: true, capture: true });
}
