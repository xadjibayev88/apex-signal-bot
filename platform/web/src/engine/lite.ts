// Yengil rejim (html.lite): kuchsiz telefonda faqat shisha orqasi xiralashtirilmaydi (eng og'ir ish shu). Harakat, tutun va rejim
// tugmasi HAMMA telefonda jonli qoladi, ular sifatini o'zi moslaydi (egasi 2026-12-27: «tutunlar yo'qolib qoldi»).
// Android ilovasi va kam xotirali qurilmada boshidan yoqiladi, boshqalarda aylantirish o'lchanadi.
const KEY = 'apex.lite.v3';
const KEEP_MS = 3 * 86_400_000;
const FRAMES = 40;
/** O'rtacha kadr shundan uzun bo'lsa (≈42 kadr/s dan past) — og'ir. */
const SLOW_MS = 24;
/** Quvvat tejashda Android ekranni aniq 30 kadrga cheklaydi: kadrlar bir tekis 33 ms, bu sekinlik emas. */
const CAP_MS = 33.3, CAP_NEAR = 2.5, CAP_SPREAD = 5;

const at = (xs: number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)] ?? 0;
export const median = (xs: number[]): number => at(xs, 0.5);
/** Telefon ulgurmayaptimi (tejash cheklovi hisobga olinmaydi). */
export function struggles(xs: number[]): boolean {
  const m = median(xs);
  if (m <= SLOW_MS) return false;
  return !(Math.abs(m - CAP_MS) < CAP_NEAR && at(xs, 0.85) - at(xs, 0.15) < CAP_SPREAD);
}

export function installLite(): void {
  const c = document.documentElement.classList;
  const w = window as Window & { AndroidAuth?: unknown; AndroidAdMob?: unknown };
  const nav = navigator as Navigator & { deviceMemory?: number };
  const inApp = !!w.AndroidAuth || !!w.AndroidAdMob; // faqat bizning APK; Telegram ham WebView, lekin u yerda o'lchanadi
  if (inApp) c.add('app');
  let was = 0;
  try { was = Number(localStorage.getItem(KEY)) || 0; } catch { /* xotira yopiq */ }
  if (inApp || Date.now() - was < KEEP_MS || (nav.deviceMemory ?? 8) <= 3 || (nav.hardwareConcurrency ?? 8) <= 3) { c.add('lite'); return; }
  let runs = 0;
  const measure = () => {
    window.removeEventListener('scroll', measure);
    const xs: number[] = [];
    let last = 0;
    requestAnimationFrame(function step(t) {
      if (last) xs.push(t - last);
      last = t;
      if (xs.length < FRAMES) return void requestAnimationFrame(step);
      if (struggles(xs)) {
        c.add('lite');
        try { localStorage.setItem(KEY, String(Date.now())); } catch { /* saqlanmasa ham shu safar ishlaydi */ }
      } else if (++runs < 3) window.setTimeout(() => window.addEventListener('scroll', measure, { passive: true }), 4000);
    });
  };
  window.setTimeout(() => window.addEventListener('scroll', measure, { passive: true }), 3000); // ochilish paytidagi yuklama hisobga kirmasin
}
