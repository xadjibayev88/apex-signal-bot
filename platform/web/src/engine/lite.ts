// Yengil rejim (html.lite): kuchsiz telefonda shisha orqasini sindirmaydi va xiralashtirmaydi, qolgan ko'rinish o'zgarmaydi.
// Android ilovasi (WebView) va kam xotirali qurilmada boshidan yoqiladi. Boshqalarda birinchi aylantirish o'lchanadi:
// kadrlar sekin chiqsa — shu yerda yoqiladi va shu qurilmada eslab qolinadi. Sozlamada tugmasi yo'q (egasi 2026-12-11).
const KEY = 'apex.lite.v2';
const FRAMES = 40;
/** O'rtacha kadr shundan uzun bo'lsa (≈42 kadr/s dan past) — og'ir. */
const SLOW_MS = 24;

export const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;

export function installLite(): void {
  const c = document.documentElement.classList;
  const w = window as Window & { AndroidAuth?: unknown; AndroidAdMob?: unknown };
  const nav = navigator as Navigator & { deviceMemory?: number };
  const inApp = !!w.AndroidAuth || !!w.AndroidAdMob; // faqat bizning APK; Telegram ham WebView, lekin u yerda o'lchanadi
  if (inApp) c.add('app');
  let was = '';
  try { was = localStorage.getItem(KEY) ?? ''; } catch { /* xotira yopiq */ }
  if (inApp || was === '1' || (nav.deviceMemory ?? 8) <= 3 || (nav.hardwareConcurrency ?? 8) <= 3) { c.add('lite'); return; }
  let runs = 0;
  const measure = () => {
    window.removeEventListener('scroll', measure);
    const xs: number[] = [];
    let last = 0;
    requestAnimationFrame(function step(t) {
      if (last) xs.push(t - last);
      last = t;
      if (xs.length < FRAMES) return void requestAnimationFrame(step);
      if (median(xs) > SLOW_MS) {
        c.add('lite');
        try { localStorage.setItem(KEY, '1'); } catch { /* saqlanmasa ham shu safar ishlaydi */ }
      } else if (++runs < 3) window.setTimeout(() => window.addEventListener('scroll', measure, { passive: true }), 4000);
    });
  };
  window.setTimeout(() => window.addEventListener('scroll', measure, { passive: true }), 3000); // ochilish paytidagi yuklama hisobga kirmasin
}
