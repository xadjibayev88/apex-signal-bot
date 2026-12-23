// Grafik geometriyasi (sof funksiyalar): nuqtalar → silliq chiziq, davr bo'yicha qator tanlash.
import type { Portfolio } from '../state/data';

export type Pt = { t: number; v: number };
export type PfSpan = 'day' | 'week' | 'month' | 'all';
const DAY = 86_400_000;
const LEN: Record<PfSpan, number> = { day: 1, week: 7, month: 30, all: 90 };

/** Tanlangan davr qatori: kun — soatlik equity, qolganlari — kunlik hamyon balansi (oldingi kun yakunidan boshlab). */
export function series(p: Portfolio | undefined, span: PfSpan, now = Date.now()): Pt[] {
  if (!p?.ok) return [];
  const equity = p.equity ?? [];
  if (span === 'day') return equity.filter((x) => x.t >= now - DAY);
  const wallet = p.wallet ?? [];
  if (wallet.length) return wallet.slice(-(LEN[span] + 1)).map((x) => ({ t: Date.parse(`${x.d}T12:00:00`), v: x.v }));
  return equity.filter((x) => x.t >= now - LEN[span] * DAY);
}

/** Qatorni n ta teng oraliqdagi balandlikka keltiradi: davr almashganda ikki grafik shu balandliklar orasida oqib o'tadi. */
export function sample(ys: readonly number[], n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (ys.length - 1), a = Math.floor(x), b = Math.min(ys.length - 1, a + 1);
    return ys[a] + (ys[b] - ys[a]) * (x - a);
  });
}

/** Monoton kubik chiziq (Fritsch–Carlson): qiymatlardan oshib ketmaydi — grafik yo'q balansni ko'rsatmaydi. */
export function smooth(pts: readonly (readonly [number, number])[]): string {
  const n = pts.length;
  if (n < 2) return '';
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0] || 1e-6);
  const m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const s = pts.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i])));
  const f = (v: number) => v.toFixed(2);
  return pts.slice(1).reduce((d, p, i) => {
    const a = pts[i], h = dx[i] / 3;
    return `${d} C${f(a[0] + h)} ${f(a[1] + s[i] * h)} ${f(p[0] - h)} ${f(p[1] - s[i + 1] * h)} ${f(p[0])} ${f(p[1])}`;
  }, `M${f(pts[0][0])} ${f(pts[0][1])}`);
}

/** Qiymatlarni chizma maydoniga joylash. Hammasi teng bo'lsa — o'rtadan tekis chiziq. */
export function place(values: number[], w: number, h: number, pad = 8): [number, number][] {
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo;
  return values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * w : w, span ? pad + (1 - (v - lo) / span) * (h - pad * 2) : h / 2]);
}
