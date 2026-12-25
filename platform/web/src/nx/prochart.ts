// ProChart hisob-kitobi (kutubxonasiz, sinovdan o'tadi).
export type Row = number[]; // [vaqt ms, ochilish, yuqori, past, yopilish, hajm?]
export interface Bar { time: number; open: number; high: number; low: number; close: number; volume: number }

/** Millisekund → soniya, foydalanuvchi soatiga suriladi (kutubxona vaqtni UTC deb chizadi). Takror va buzuq qatorlar tushib qoladi. */
export function toBars(rows: Row[], offsetMin = -new Date().getTimezoneOffset()): Bar[] {
  const out: Bar[] = [];
  for (const r of rows) {
    const [t, open, high, low, close, volume = 0] = r;
    const time = Math.floor(t / 1000) + offsetMin * 60;
    if (![time, open, high, low, close].every(Number.isFinite) || (out.length && time <= out[out.length - 1].time)) continue;
    out.push({ time, open, high: Math.max(high, open, close), low: Math.min(low, open, close), close, volume: Number.isFinite(volume) ? volume : 0 });
  }
  return out;
}

/** Oxirgi shamni jonli narxga suradi. Narx grafikdan juda uzoq bo'lsa (boshqa bozor) — tegmaydi. */
export function withLive(bars: Bar[], live?: number | null): Bar[] {
  const b = bars[bars.length - 1];
  if (!b || live == null || !(live > 0) || Math.abs(live / b.close - 1) > 0.2) return bars;
  return [...bars.slice(0, -1), { ...b, close: live, high: Math.max(b.high, live), low: Math.min(b.low, live) }];
}

/** Kirish, TP va SL doim ko'rinib tursin: avtomatik masshtab shu oraliqqacha kengayadi. */
export function clampRange<T extends { priceRange: { minValue: number; maxValue: number } | null }>(info: T | null, r: { lo: number; hi: number } | null): T | null {
  if (!info?.priceRange || !r) return info;
  return { ...info, priceRange: { minValue: Math.min(info.priceRange.minValue, r.lo), maxValue: Math.max(info.priceRange.maxValue, r.hi) } };
}

/** Narxga mos kasr xonalari: 49602.70, 3.1234, 0.058240. */
export const decimalsOf = (v: number) => (v > 0 ? Math.min(8, Math.max(2, 4 - Math.floor(Math.log10(v)))) : 2);

export function legendOf(b: { open: number; high: number; low: number; close: number } | undefined, time: number) {
  if (!b) return null;
  const ch = b.open ? (b.close / b.open - 1) * 100 : 0;
  return { time, open: b.open, high: b.high, low: b.low, close: b.close, up: b.close >= b.open, pct: `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(2)}%` };
}
