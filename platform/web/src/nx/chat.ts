// Umumiy chat: server javobini birlashtirish va qurilmadagi belgilar (sof funksiyalar testlanadi).
export interface ChatMsg {
  id: number; uid: number; nick: string; admin: boolean; text: string; at: number; mine: boolean;
  reply: { nick: string; text: string } | null;
  reports?: number;
}
export interface Feed {
  messages: ChatMsg[];
  more?: boolean;
  nick?: string | null;
  admin?: boolean;
  mutedUntil?: number | null;
  here?: string[];
  online?: number;
  gone?: number[];
}

/** Bor xabarlarga yangilarini qo'shadi: takrorlarsiz, tartib bilan, yashirilganlarisiz. O'zgarish bo'lmasa — o'sha massiv. */
export function merge(cur: ChatMsg[], add: ChatMsg[], gone: number[] = []): ChatMsg[] {
  const drop = new Set(gone);
  const have = new Map(cur.map((m) => [m.id, m]));
  const fresh = add.filter((m) => !drop.has(m.id) && !have.has(m.id));
  const reported = add.some((m) => have.has(m.id) && have.get(m.id)!.reports !== m.reports);
  if (!fresh.length && !reported && !cur.some((m) => drop.has(m.id))) return cur;
  for (const m of add) have.set(m.id, m);
  return [...have.values()].filter((m) => !drop.has(m.id)).sort((a, b) => a.id - b.id);
}

export const lastId = (m: ChatMsg[]): number => (m.length ? m[m.length - 1].id : 0);

const GROUP_MS = 5 * 60_000;
/** Bir odamning ketma-ket xabarlari bitta guruh: ism faqat birinchisida. */
export const startsGroup = (prev: ChatMsg | undefined, m: ChatMsg): boolean => !prev || prev.uid !== m.uid || m.at - prev.at > GROUP_MS || !sameDay(prev.at, m.at);
export const sameDay = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString();

/** Taxallusga doim bir xil rang (8 tadan biri). */
export const hueOf = (uid: number): number => (uid * 137) % 360;

const SEEN = 'apex.chat.seen';
const HIDDEN = 'apex.chat.hidden';
export function readSeen(): number {
  try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; }
}
export function writeSeen(id: number) {
  try { if (id > readSeen()) localStorage.setItem(SEEN, String(id)); } catch { /* xotira yopiq */ }
}
export function readHidden(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN) || '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
  } catch { return []; }
}
export function writeHidden(ids: number[]) {
  try { localStorage.setItem(HIDDEN, JSON.stringify(ids.slice(-200))); } catch { /* xotira yopiq */ }
}
