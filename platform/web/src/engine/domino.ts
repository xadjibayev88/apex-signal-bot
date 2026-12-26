// Domino zanjiri: PIN toshlari qanday yiqiladi (burchak — daraja, vaqt — ms). Sof hisob; ko'rinishi — ui/pinStage.ts.
// O'lcham birligi — toshning eni.
export const TILE_H = 1.69;
export const TILE_D = 0.3;
export const STEP = 1.43;
const RAD = Math.PI / 180;

/** Keyingi tosh `next`° yotgan bo'lsa, unga suyangan tosh necha daraja yotadi (toshlar bir-biriga kirib ketmaydi). */
export const lean = (next: number): number => next + Math.asin((STEP * Math.cos(next * RAD) - TILE_D) / TILE_H) / RAD;
/** Tosh keyingisiga shu burchakda tegadi. */
export const TOUCH = lean(0);
/** Ikki zarba orasi: har bir urilish alohida eshitiladigan qilib (egasi 2026-12-27). */
export const hitGap = (n: number): number => (n > 4 ? 92 : 124);

const PUSH = 0.68; // zarbadan olgan tezligi (qolgani — og'irlik kuchi)
const BOUNCE_MS = 110;
const BOUNCE = 5;
const speed = (n: number) => (TOUCH * PUSH) / hitGap(n);
const weight = (n: number) => (TOUCH * (1 - PUSH)) / hitGap(n) ** 2;
const lastMs = (n: number) => { const v = speed(n), g = weight(n) * 1.6; return (Math.sqrt(v * v + 360 * g) - v) / (2 * g); };

/** Oxirgi tosh yerga tushadigan payt va hammasi tinchigan payt (birinchi tosh zarba olgandan hisoblanadi). */
export const landAt = (n: number): number => (n - 1) * hitGap(n) + lastMs(n);
export const restAt = (n: number): number => landAt(n) + BOUNCE_MS;

/** `t` ms da hamma toshning burchagi. Vaqtni orqaga yurgizsa — toshlar o'sha yo'l bilan qayta turadi. */
export function fall(n: number, t: number): number[] {
  const a = new Array<number>(n).fill(0);
  if (t <= 0) return a;
  const gap = hitGap(n);
  const k = Math.min(n - 1, Math.floor(t / gap)); // hozir zarba olgan eng oldingi tosh
  const d = t - k * gap;
  if (k < n - 1) a[k] = speed(n) * d + weight(n) * d * d;
  else {
    const end = lastMs(n), q = (d - end) / BOUNCE_MS;
    a[k] = q < 0 ? speed(n) * d + weight(n) * 1.6 * d * d : 90 - (q < 1 ? BOUNCE * Math.sin(Math.PI * q) * (1 - q) : 0);
  }
  for (let i = k - 1; i >= 0; i--) a[i] = lean(a[i + 1]);
  return a;
}
