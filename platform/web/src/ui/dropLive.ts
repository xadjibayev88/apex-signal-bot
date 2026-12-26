// Jonli Apex AI tomchisi — butun ilovada bitta tuval (egasi 2026-12-26). Odatda pastki menyuda turadi; ovozli oyna ochilsa shu
// tuvalning o'zi oynaga ko'chadi, yopilsa menyuga qaytadi: tutun uzilmaydi va ikkinchi WebGL ochilmaydi.
// Tuval ekranda turgan paytda hech qachon bo'shatilmaydi: Android yo'qolgan tuvalni oq to'rtburchak qilib ko'rsatadi. Kontekstni
// telefonning o'zi olib qo'ysa, tuval darhol yashirinadi, tagidagi tayyor rasm ko'rinib qoladi va keyinroq qayta quriladi.
// Kuchsiz telefonda ham jonli, faqat mayinroq chiziladi; «Kam harakat»da faqat rasm.
import { reducedMotion } from '../engine/reduce-motion';
import { CANVAS, DropPainter, POSTER } from './dropPaint';

export interface DropHost {
  /** Tuval shu element ichiga qo'yiladi; tayyor bo'lganda unga `data-live` beriladi. */
  el: HTMLElement;
  size: number;
  zoom: number;
  fps: number;
  think?: () => boolean;
  level?: () => number;
  /** Tomchi hozir ko'rinadimi (menyu pastga cho'kkan yoki oyna ostida bo'lsa chizilmaydi). */
  seen?: () => boolean;
}

/** Telefon ulgurmasa tuval mayinroq chiziladi. */
const DPR = [2, 1.5, 1];
const SLOW_MS = 42, SLOW_FRAMES = 30;
/** Ekranga shuncha vaqt tegilmasa tutun kamroq kadrda yuradi: quvvat tejaladi. */
const REST_AFTER_MS = 40_000, REST_FPS = 12;
const RETRY_MS = 1500, RETRIES = 4;

const hosts: DropHost[] = [];
const top = (): DropHost | undefined => hosts[hosts.length - 1];
const look = { ...POSTER };
const want = { pop: 0, x: 0, y: 0, pull: 0 };
let painter: DropPainter | null = null;
let making = false, watching = false;
let raf = 0, seen = 0, drawn = 0, touched = 0, spring = 0, slow = 0, q = 0, lost = 0;

const allowed = () => !reducedMotion();
const lite = () => document.documentElement.classList.contains('lite');

function paint(): void {
  const h = top();
  if (painter && h) painter.draw(look);
}

/** Tuval eng ustki egasiga ko'chadi va shu zahoti chiziladi. */
function seat(): void {
  const h = top();
  if (!painter || !h) return;
  const cv = painter.canvas, was = cv.parentElement;
  if (was !== h.el) {
    if (was) delete was.dataset.live;
    h.el.appendChild(cv);
  }
  painter.resize(Math.round(h.size * CANVAS * Math.min(DPR[q], window.devicePixelRatio || 1)));
  paint();
  h.el.dataset.live = '';
  wake();
}

async function make(): Promise<void> {
  if (painter || making || !top() || !allowed()) return;
  making = true;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (cv.parentElement) delete cv.parentElement.dataset.live;
    cv.remove();
    if (painter?.canvas !== cv) return;
    painter = null;
    if (++lost <= RETRIES) window.setTimeout(() => void make(), RETRY_MS);
  });
  const p = await DropPainter.make(cv).catch(() => null);
  making = false;
  if (!p) return;
  painter = p;
  if (lite()) q = Math.max(q, 1);
  watch();
  if (top()) { look.zoom = top()!.zoom; seat(); }
}

function wake(): void {
  if (!raf && painter && top()) { seen = 0; raf = requestAnimationFrame(frame); }
}

function frame(ms: number): void {
  raf = 0;
  const h = top();
  if (!painter || !h || document.hidden || h.seen?.() === false) return; // uxlaydi, `watch` uyg'otadi
  raf = requestAnimationFrame(frame);
  const gap = seen ? ms - seen : 16;
  seen = ms;
  slow = gap > SLOW_MS && gap < 500 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > SLOW_FRAMES && q < DPR.length - 1) { q++; slow = 0; seat(); }
  if (ms - drawn < 1000 / (ms - touched > REST_AFTER_MS ? Math.min(REST_FPS, h.fps) : h.fps) - 5) return;
  step(h, Math.min(0.05, (ms - drawn) / 1000 || 0.016));
  drawn = ms;
  paint();
}

function step(h: DropHost, dt: number): void {
  const k = (v: number) => 1 - Math.exp(-dt * v);
  look.think += ((h.think?.() ? 1 : 0) - look.think) * k(3);
  want.pop = Math.max(want.pop * Math.exp(-dt * 2.6), (h.level?.() ?? 0) * 0.85);
  look.pop += (want.pop - look.pop) * k(14);
  look.zoom += (h.zoom - look.zoom) * k(5);
  look.x += (want.x - look.x) * k(14);
  look.y += (want.y - look.y) * k(14);
  spring += ((want.pull - look.pull) * 190 - spring * 11) * dt; // prujina: qo'yib yuborilsa tebranib qaytadi
  look.pull += spring * dt;
  look.t += dt * (0.9 + look.think * 1.7 + look.pop * 1.5);
  look.w += dt * (0.7 + look.think * 1.5);
}

/** Menyu qayta chiqsa, oyna yopilsa yoki ilovaga qaytilsa tutun yana yuradi. */
function watch(): void {
  if (watching) return;
  watching = true;
  document.addEventListener('visibilitychange', wake);
  new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['data-over', 'data-sheet', 'class'] });
  const touch = () => { touched = performance.now(); };
  window.addEventListener('pointerdown', touch, { passive: true, capture: true });
  window.addEventListener('scroll', touch, { passive: true });
  touch();
}

/** Tomchini shu joyga o'tkazadi; qaytargan funksiya — oldingi egasiga qaytarish. */
export function mountDrop(h: DropHost): () => void {
  hosts.push(h);
  if (painter) seat(); else void make();
  return () => {
    const i = hosts.indexOf(h);
    if (i < 0) return;
    hosts.splice(i, 1);
    delete h.el.dataset.live;
    want.pull = 0;
    if (top()) seat(); else painter?.canvas.remove();
  };
}

/** Tutun bir lahza yonadi (bosildi, yangi javob keldi). */
export function popDrop(k: number): void { want.pop = Math.max(want.pop, k); wake(); }
/** Barmoqqa ergashib cho'ziladi: x, y −1…1. */
export function pullDrop(x: number, y: number): void { want.x = x; want.y = y; want.pull = Math.min(1.5, 0.55 + Math.hypot(x, y) * 0.6); }
export function freeDrop(): void { want.pull = 0; }
