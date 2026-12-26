// Zinapoya hisob-kitobi (sinovdan o'tadi).
/** Narx foyda tomonga necha foiz yurgan (Short'da pastga tushgani — foyda). */
export const moveOf = (px: number, entry: number, long: boolean): number => ((long ? px - entry : entry - px) / entry) * 100;

/** Ishorali son: 3.75 → «+3.75», −2.5 → «−2.50». Yaxlitlanganda nol bo'lsa ishorasiz. */
export function signed(v: number, d = 1): string {
  const s = Math.abs(v).toFixed(d);
  return `${Number(s) === 0 ? '' : v > 0 ? '+' : '−'}${s}`;
}

/** Foyda foizi: 100 dan katta bo'lsa kasrsiz (+100%), aks holda bitta xona (+62.5%). */
export const roi = (v: number): string => `${signed(v, Math.abs(v) >= 99.95 ? 0 : 1)}%`;

/** Yopilgan signal grafigi uchun sham oraliqlari: savdoning boshi grafikka sig'adiganlari, avval eng mayini. */
export const FRAMES: [string, string, number][] = [['5m', '5 daqiqa', 300], ['15m', '15 daqiqa', 900], ['1h', '1 soat', 3600], ['4h', '4 soat', 14_400]];
const BARS = 276, NICE = 110;
export function framesFor(created: number, closed: number, now = Date.now()): { list: typeof FRAMES; first: string } {
  const list = FRAMES.filter(([, , step]) => (now - created) / 1000 / step < BARS);
  const use = list.length ? list : FRAMES.slice(-1);
  const good = use.find(([, , step]) => (closed - created) / 1000 / step <= NICE) ?? use[use.length - 1];
  const i = use.indexOf(good);
  return { list: use.slice(Math.max(0, Math.min(i, use.length - 3)), Math.max(0, Math.min(i, use.length - 3)) + 3), first: good[0] };
}

/** Davomiyligi: 4 soat 5 daqiqa, 2 kun 3 soat. */
export function lasted(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} daqiqa`;
  if (m < 1440) return m % 60 ? `${Math.floor(m / 60)} soat ${m % 60} daqiqa` : `${m / 60} soat`;
  const h = Math.round(m / 60);
  return h % 24 ? `${Math.floor(h / 24)} kun ${h % 24} soat` : `${h / 24} kun`;
}
