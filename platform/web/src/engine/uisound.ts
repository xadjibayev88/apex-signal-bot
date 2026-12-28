// Interfeys ovozlari (egasi 2026-12-26): yengil bosish tovushlari. Fayllar — public/sfx/ui, hammasi qisqa va bir xil balandlikda.
// Manbalar: egasi yuborgan Mixkit fayllari — asosiy.wav (Click melodic tone 1129), xato.wav (Negative tone interface tap 2569),
// yutuq.wav (Quick win 269); qolganlari Pixabay to'plamidan: bosish (202966 — egasining videosidagi bosishga eng yaqini),
// tanlov (359721), klavish (316482), bolim (360034), yoqish/ochirish (394001), ochildi/yopildi (358894, 358892). PIN toshlari (domino, zarba, yotdi) — tools/shisha/domino_ovoz.py.
// Ikkala litsenziya ham ilova ichida ishlatishga ruxsat beradi. Eski to'plam: src/_parked/sfx-ui.
// Fayllar oldindan ochib qo'yiladi (dekodlangan), shuning uchun bosilganda kechikmaydi. Hech narsa tasodifiy emas:
// qaysi element bosilsa — o'sha turdagi ovoz. Profil → Ilova → «Ovoz effektlari» o'chirilsa, hammasi jim.

import { whenCalm } from './calm';

const FILES = {
  tap: 'bosish', main: 'asosiy', select: 'tanlov', tab: 'bolim', on: 'yoqish', off: 'ochirish', open: 'ochildi', close: 'yopildi',
  key: 'klavish', stone: 'domino', strike: 'zarba', rest: 'yotdi', correct: 'yutuq', wrong: 'xato',
} as const;
export type UiSound = keyof typeof FILES;

const DIR = './sfx/ui/';
/** Fayllar bir xil cho'qqiga keltirilgan; quloqqa bir tekis eshitilishi uchun har biriga o'z balandligi. */
const GAIN: Record<UiSound, number> = { tap: 0.44, main: 0.17, select: 0.17, tab: 0.18, on: 0.18, off: 0.13, open: 0.12, close: 0.1, key: 0.19, stone: 0.58, strike: 0.7, rest: 0.68, correct: 0.36, wrong: 0.35 };
/** Bir bosishda ikki marta chalinmasin (umumiy qatlam va sahifaning o'zi). */
const GAP_MS = 70;

const KEY = 'apex.sound';
let enabled = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
let ctx: AudioContext | null = null;
const asked = new Set<UiSound>(); // yuklanyapti yoki yuklangan
let lastAt = 0;
const buffers = new Map<string, AudioBuffer>();

type Win = Window & { webkitAudioContext?: typeof AudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };

/** Ilovada bitta audio kontekst: telefonlarda ularning soni cheklangan. */
export function audioCtx(): AudioContext | null {
  try {
    const C = window.AudioContext ?? (window as Win).webkitAudioContext;
    if (!C) return null;
    ctx ??= new C();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export const uiSoundOn = (): boolean => enabled;
export function setUiSound(on: boolean): void {
  enabled = on;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* xotira yopiq */ }
  if (on) preload();
}

const ALL = Object.keys(FILES) as UiSound[];
/** PIN ekrani tovushlari: klavish birinchi. */
const PIN: UiSound[] = ['key', 'strike', 'stone', 'rest', 'wrong', 'correct'];

function preload(kinds: UiSound[] = ALL): void {
  const O = window.OfflineAudioContext ?? (window as Win).webkitOfflineAudioContext;
  const need = kinds.filter((k) => !asked.has(k));
  if (!O || !need.length) return;
  const dec = new O(1, 1, 44100);
  for (const name of need) {
    asked.add(name);
    void fetch(`${DIR}${FILES[name]}.wav`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => dec.decodeAudioData(b))
      .then((b) => buffers.set(name, b))
      .catch(() => asked.delete(name)); // ovozsiz ham hammasi ishlaydi; keyingi safar qayta so'raladi
  }
}

/** PIN — ilovaning birinchi ekrani: uning tovushlari `whenCalm` ni kutmaydi, aks holda raqamlar jim teriladi. */
export function warmPinSound(): void {
  if (typeof window !== 'undefined' && enabled) preload(PIN);
}

/** PIN fayllari hali kelmagan bo'lsa (sekin internet) — shu yerda yasalgan qisqa, ularga o'xshash zarba: [Hz, so'nishi, davomi] (soniya). */
const SPARE: Partial<Record<UiSound, [number, number, number]>> = { key: [540, 0.014, 0.07], strike: [1900, 0.04, 0.2], stone: [1390, 0.03, 0.15], rest: [340, 0.05, 0.24] };
function spare(c: AudioContext, [hz, fade, len]: [number, number, number]): AudioBuffer {
  const rate = c.sampleRate, b = c.createBuffer(1, Math.ceil(rate * len), rate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = 0.89 * Math.min(1, i / (rate * 0.002)) * Math.exp(-i / (rate * fade)) * Math.sin((2 * Math.PI * hz * i) / rate);
  return b;
}

/**
 * Ovoz chalindimi — yo'q bo'lsa (fayl hali kelmagan) chaqiruvchi o'zining zaxira ohangini chaladi.
 * `rate` — balandroq yoki pastroq ohang, `delay` — necha ms dan keyin (harakatga aniq tushishi uchun).
 */
export function uiSound(kind: UiSound, { rate = 1, delay = 0 }: { rate?: number; delay?: number } = {}): boolean {
  if (!enabled) return false;
  const ready = buffers.get(kind);
  const own = SPARE[kind];
  const c = ready || own ? audioCtx() : null;
  const buf = ready ?? (c && own && spare(c, own));
  if (!buf || !c) return false;
  const now = performance.now();
  const soft = kind === 'tap' || kind === 'main' || kind === 'select' || kind === 'tab';
  if (soft && now - lastAt < GAP_MS) return true;
  if (!delay) lastAt = now;
  // Telefon ovozni biroz kechiktirib chiqaradi: harakatga tushadigan tovush shuncha oldin yuboriladi
  const lag = Math.min(0.12, (c.outputLatency || c.baseLatency || 0));
  const src = c.createBufferSource();
  const g = c.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate;
  g.gain.value = GAIN[kind];
  src.connect(g).connect(c.destination);
  src.start(delay ? Math.max(c.currentTime, c.currentTime + delay / 1000 - lag) : 0);
  return true;
}

const SILENT = '[data-sfx="off"], input, textarea, select';
const SWITCH = '[role="switch"]';
const PICK = '[role="radio"], [role="tab"], [role="option"], [role="checkbox"], [role="gridcell"], [aria-pressed], .nx-seg button, .px-tabs button, .seg button, .sx-chip';
const CLOSE = '[data-sfx="close"]';
const MAIN = '.nx-btn:not(.ghost)'; // sahifadagi asosiy tugma

/** Bosilgan elementga mos ovoz (null — jim). */
export function soundFor(el: Element, dock = '.nx-dock, .sidebar'): UiSound | null {
  if (el.closest(SILENT)) return null;
  if (el.closest(dock)) return 'tab';
  if (el.matches(SWITCH)) return el.getAttribute('aria-checked') === 'true' ? 'off' : 'on';
  if (el.matches(CLOSE)) return 'close';
  if (el.matches(PICK)) return 'select';
  return el.matches(MAIN) ? 'main' : 'tap';
}

/** Oyna ochildi yoki yopildi: hamma oyna to'g'ridan-to'g'ri body ichiga chiqadi. PIN ekrani (`.vault`) o'z ovozini o'zi chaladi. */
const SHEET = '.modal-back:not(.bye), .px-wiz:not(.bye), .nx-ai:not(.bye)'; // `.bye` — yopilish harakati ketayotgan oyna (engine/leave.ts)
function watchSheets(): void {
  let n = document.querySelectorAll(SHEET).length;
  new MutationObserver(() => {
    const now = document.querySelectorAll(SHEET).length;
    if (now !== n) uiSound(now > n ? 'open' : 'close');
    n = now;
  }).observe(document.body, { childList: true });
}

/**
 * Sensorli ekranda brauzer ovozga barmoq KO'TARILGANDA ruxsat beradi, PIN tugmasi esa bosilgan zahoti chalinadi: birinchi
 * tovush navbatda kutib qoladi. Shu yerda uyg'otiladi (kontekst ochilmagan bo'lsa — hech narsa qilinmaydi).
 */
function wakeCtx(): void {
  if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined);
}

export function installUiSound(): void {
  if (typeof window === 'undefined') return;
  for (const e of ['pointerup', 'keydown']) window.addEventListener(e, wakeCtx, { capture: true, passive: true });
  whenCalm(() => { if (enabled) preload(); });
  watchSheets();
}
