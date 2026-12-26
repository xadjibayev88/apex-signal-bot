// Jonli shisha shakllar sahnasi (buqa, ayiq, raketa): bitta umumiy tuval, ekranda ko'ringan oxirgi shaklga o'tadi.
// Shaklning o'zi nima qilishini engine/beastLife.ts va rocketLife.ts hal qiladi; bu yerda — vaqt, joy, quvvat. Ko'rinmasa — chizilmaydi.
import { currentSkin } from '../engine/theme';
import { animal } from '../engine/beastLife';
import { clamp, type Life } from '../engine/life';
import { rocket } from '../engine/rocketLife';
import { BeastPainter, OVER, type LiveKind } from './beastPaint';

const KINDS: readonly LiveKind[] = ['bull', 'bear', 'rocket'];
const MAX_PX = 760;
/** Telefon kuchi o'lchab boriladi: kadr cho'zilsa avval o'lcham, keyin (tinch turganda) kadr soni kamayadi. */
const TIERS = [{ dpr: 3, rest: 10, move: 0 }, { dpr: 1.7, rest: 30, move: 0 }, { dpr: 1.3, rest: 45, move: 30 }] as const;
const SLOW_MS = 21;
const PROBE_FRAMES = 36;

interface Show { host: HTMLElement; kind: LiveKind; life: Life; seen: boolean; drawn: boolean }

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

/** `from` — necha px o'ngdan kirib keladi; 0 — joyida turibdi. */
export const life = (kind: LiveKind, from: number): Life => (kind === 'rocket' ? rocket(from) : animal(kind, from));

/** Model, yorug'lik va shader oldindan tayyorlanadi: oyna ochilganda shakl kutmasdan chiqadi. */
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
  await Promise.all(KINDS.map((k) => p.load(k, skin)));
  if (p !== painter || home) return;
  p.resize(96); // birinchi chizish sekin bo'ladi: uni ekranda emas, shu yerda o'tkazamiz
  for (const kind of KINDS) { const l = life(kind, 0); l.step(0, 96, false); p.draw(kind, skin, l.mats, l.glow); }
}

export const ready = (kind: LiveKind): boolean => !!painter?.has(kind, currentSkin());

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

/** `enter` — ekran chetidan kirib kelsin (faqat hammasi tayyor bo'lsa). Qaytaradi: to'xtatuvchi. */
export function show(host: HTMLElement, kind: LiveKind, enter: boolean): () => void {
  const io = new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; pick(); }, { rootMargin: '40px' });
  const s: Show = { host, kind, life: life(kind, enter ? Math.min(230, window.innerWidth - host.getBoundingClientRect().left + 30) : 0), seen: true, drawn: false };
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

function frame(at: number): void {
  raf = 0;
  const s = now, p = painter;
  if (!s || !p || document.hidden) return;
  raf = requestAnimationFrame(frame);
  weigh(at - tick);
  tick = at;
  const { dpr, rest, move } = TIERS[tier], off = s.host.dataset.run !== undefined;
  if (s.drawn && at - last < (s.life.busy || off ? move : rest)) return;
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
  s.life.step(dt, box, off);
  p.draw(s.kind, skin, s.life.mats, s.life.glow);

  const c = p.canvas.style, { x, y, scale, alpha } = s.life.place;
  c.transform = Math.abs(x) + Math.abs(y) > 0.05 || scale !== 1 ? `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` : '';
  c.opacity = alpha < 1 ? alpha.toFixed(3) : '';
  s.drawn = true;
  if (!s.host.classList.contains('live')) s.host.classList.add('live');
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { wake(); revive(); });
  document.addEventListener('pointerdown', (e) => {
    const s = now, t = e.target as Element | null;
    if (!s || !t?.closest) return;
    const same = s.host.closest('.sheet, .aur, .nx-card, .px-wiz');
    if (!same?.contains(t)) return;
    const r = s.host.getBoundingClientRect();
    s.life.poke(clamp((e.clientX - r.left - r.width / 2) / 160, -1, 1));
  }, { passive: true, capture: true });
}
