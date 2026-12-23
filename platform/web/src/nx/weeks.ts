// Natijalar ustunlari: oylar kam bo'lsa (3 tadan kam) o'sha kunlik yozuvlar haftalarga yig'iladi — bitta yolg'iz ustun chiqmaydi.
import type { Stats } from '../state/data';

export type Bar = { id: string; from: Date; to: Date; n: number; w: number; sum: number };
const day = (s: string) => new Date(`${s}T12:00:00`);
const plus = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** Dushanbadan boshlanadigan haftalar, birinchi yozuvdan bugungacha; bo'sh hafta ham o'z o'rnida qoladi. */
export function weeks(rows: NonNullable<Stats['days']>, now = new Date(), max = 6): Bar[] {
  if (!rows.length) return [];
  const sorted = [...rows].sort((a, b) => a.d.localeCompare(b.d));
  const monday = (d: Date) => plus(d, -((d.getDay() + 6) % 7));
  const last = Math.max(now.getTime(), day(sorted[sorted.length - 1].d).getTime());
  const out: Bar[] = [];
  for (let from = monday(day(sorted[0].d)); from.getTime() <= last; from = plus(from, 7)) {
    const to = plus(from, 6);
    const mine = sorted.filter((r) => { const t = day(r.d).getTime(); return t >= from.getTime() && t <= to.getTime(); });
    out.push({ id: from.toDateString(), from, to, n: mine.reduce((a, r) => a + r.n, 0), w: mine.reduce((a, r) => a + r.w, 0), sum: mine.reduce((a, r) => a + r.net, 0) });
  }
  return out.slice(-max);
}

export function months(rows: NonNullable<Stats['months']>, max = 6): Bar[] {
  return rows.slice(-max).map((r) => {
    const [y, m] = r.m.split('-').map(Number);
    return { id: r.m, from: new Date(y, m - 1, 1, 12), to: new Date(y, m, 0, 12), n: r.n, w: r.w, sum: r.sum };
  });
}
