// Kartalar taxlami: bitta narsaga bitta karta (egasi 2026-12-26: «bitta ma'lumot so'rasam, ikkita bo'lib ketyapti»).
// Shu tanga yoki bo'lim yana so'ralsa, turgan kartaning o'zi yangilanadi. To'liq ochiq karta doim bitta, qolgani qator bo'lib yig'iladi.
import type { CardData, Kind } from './tools';

/** `about` — qaysi tanga haqida (karta to'lguncha ham ko'rinadi). */
export interface Card { id: number; turn: number; kind: Kind; state: 'work' | 'done' | 'fail'; data?: CardData; folded: boolean; about: string }

/** Ochiq karta ustida ko'pi bilan shuncha yig'ilgan qator turadi; past ekranda bittasi ko'rinadi (ui/voice.css). */
const ROWS = 2;
const fold = (c: Card): Card => (c.folded ? c : { ...c, folded: true });

/** Karta ochadi. Natijadagi `id` — yangi yoki turgan kartaniki. */
export function openCard(cards: readonly Card[], c: Pick<Card, 'id' | 'turn' | 'kind' | 'about'>): { id: number; cards: Card[] } {
  const same = cards.find((x) => x.kind === c.kind && x.about === c.about), id = same?.id ?? c.id;
  return { id, cards: [...cards.filter((x) => x !== same).map(fold).slice(-ROWS), { ...c, id, state: 'work', data: same?.data, folded: false }] };
}

export const fillCard = (cards: readonly Card[], id: number, data?: CardData): Card[] => cards.map((c) => (c.id === id ? { ...c, state: data ? 'done' : 'fail', data } : c));

/** Yangi savol boshlandi: oxirgi karta qatorga yig'iladi, qolgani ketadi. */
export const restCards = (cards: readonly Card[]): Card[] => cards.filter((c) => c.state === 'done').slice(-1).map(fold);
