// «Harakatni kamaytirish» (egasi 2026-12-19): telefon sozlamasi (prefers-reduced-motion) yoki ilovadagi tugma.
// Yoqilganda <html data-motion="reduce"> bo'ladi: siljish, aylanish, sakrash o'chadi, o'rniga qisqa xiralashish qoladi.
const KEY = 'app.motion';
export type MotionPref = 'system' | 'reduce';

const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);

export function getMotionPref(): MotionPref {
  try {
    return localStorage.getItem(KEY) === 'reduce' ? 'reduce' : 'system';
  } catch {
    return 'system';
  }
}

/** Harakat kamaytirilishi kerakmi: ilovadagi tugma yoki telefon sozlamasi. */
export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  // Faqat ilovadagi tugma: ko'p Android telefonlar quvvat tejashda tizim sozlamasini yoqib qo'yadi va ilova
  // butunlay harakatsiz qolardi (egasi 2026-12-20: «animatsiyalar umuman yo'q»).
  return getMotionPref() === 'reduce';
}

export function applyMotionPref(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = reducedMotion() ? 'reduce' : 'full';
}

export function setMotionPref(p: MotionPref): void {
  try {
    if (p === 'reduce') localStorage.setItem(KEY, 'reduce');
    else localStorage.removeItem(KEY);
  } catch {
    /* saqlab bo'lmasa ham shu sessiyada ishlaydi */
  }
  applyMotionPref();
}

let watching = false;
/** Ilova ochilganda bir marta: holatni qo'yadi va telefon sozlamasi o'zgarsa yangilaydi. */
export function initMotionPref(): void {
  applyMotionPref();
  if (watching) return;
  watching = true;
  mq()?.addEventListener?.('change', applyMotionPref);
}
