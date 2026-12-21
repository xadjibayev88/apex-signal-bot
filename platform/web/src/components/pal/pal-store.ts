// Maskotning umumiy kayfiyati va gaplari (egasi 2026-12-19): ilovaning istalgan joyidan o'zgartiriladi,
// burchakdagi va sahifalardagi maskotlar shu holatni ko'rsatadi.
import { useSyncExternalStore } from 'react';

export type PalMood = 'idle' | 'happy' | 'cheer' | 'love' | 'sad' | 'shock' | 'think' | 'sleep' | 'wink' | 'listen' | 'talk' | 'curious'
  | 'angry' | 'proud' | 'laugh' | 'cool' | 'shy' | 'silly' | 'nervous' | 'star';
/** Tasodifiy qiliqlar uchun yuzlar (20 ta). Harakatlar bilan birga 300+ birikma beradi. */
export const PAL_FACES: PalMood[] = ['happy', 'cheer', 'love', 'sad', 'shock', 'think', 'wink', 'curious', 'angry', 'proud', 'laugh', 'cool', 'shy', 'silly', 'nervous', 'star', 'listen', 'idle', 'sleep', 'talk'];
type State = { mood: PalMood; say: string | null; sayId: number };

let state: State = { mood: 'idle', say: null, sayId: 0 };
const subs = new Set<() => void>();
let moodTimer = 0;
let sayTimer = 0;
const emit = () => subs.forEach((f) => f());

/** Kayfiyatni o'zgartiradi; `ms` berilsa, shuncha vaqtdan keyin tinch holatga qaytadi. */
export function palMood(mood: PalMood, ms = 0) {
  clearTimeout(moodTimer);
  state = { ...state, mood };
  emit();
  if (ms > 0) moodTimer = window.setTimeout(() => { state = { ...state, mood: 'idle' }; emit(); }, ms);
}

/** Maskot gap yozadi (pufakcha), ixtiyoriy kayfiyat bilan. */
export function palSay(text: string, mood: PalMood = 'happy', ms = 5200) {
  clearTimeout(sayTimer);
  state = { ...state, say: text, sayId: state.sayId + 1 };
  emit();
  palMood(mood, ms);
  sayTimer = window.setTimeout(() => { state = { ...state, say: null }; emit(); }, ms);
}

export function palHush() {
  clearTimeout(sayTimer);
  state = { ...state, say: null };
  emit();
}

export function usePal(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

// Ko'zlar barmoq/sichqoncha tomonga qaraydi: barcha .pal elementlariga CSS o'zgaruvchilari yoziladi.
let tracking = false;
export function startPalEyes() {
  if (tracking || typeof window === 'undefined') return;
  tracking = true;
  let raf = 0;
  let px = window.innerWidth / 2;
  let py = window.innerHeight / 2;
  const apply = () => {
    raf = 0;
    document.querySelectorAll<HTMLElement>('.pal').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const dx = px - (r.left + r.width / 2);
      const dy = py - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 260);
      el.style.setProperty('--ex', ((dx / d) * k * 6).toFixed(2));
      el.style.setProperty('--ey', ((dy / d) * k * 5).toFixed(2));
    });
  };
  const on = (x: number, y: number) => { px = x; py = y; if (!raf) raf = requestAnimationFrame(apply); };
  window.addEventListener('pointermove', (e) => on(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', (e) => on(e.clientX, e.clientY), { passive: true });
  window.addEventListener('scroll', () => on(px, py + (Math.random() - 0.5) * 40), { passive: true });
}
