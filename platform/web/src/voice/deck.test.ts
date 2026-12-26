import { describe, expect, it } from 'vitest';
import { fillCard, openCard, restCards, type Card } from './deck';

const open = (cards: Card[], id: number, about = 'BTC', kind: Card['kind'] = 'price', turn = 1) => openCard(cards, { id, turn, kind, about });
const page = { kind: 'page', page: 'stats' } as const;

describe('kartalar taxlami: bitta narsaga bitta karta', () => {
  it('shu tanga yana so\'ralsa, turgan kartaning o\'zi yangilanadi (egasi 2026-12-26: «ikkita bo\'lib ketyapti»)', () => {
    const a = open([], 1), b = open(fillCard(a.cards, a.id, page), 2);
    expect(b.id).toBe(1);
    expect(b.cards).toHaveLength(1);
    expect(b.cards[0]).toMatchObject({ id: 1, state: 'work', folded: false, data: page }); // yangi raqam kelguncha eskisi turadi
  });
  it('keyingi savolda ham o\'sha tanganing yig\'ilgan qatori ko\'paymaydi, ochiladi', () => {
    const old = restCards(fillCard(open([], 1).cards, 1, page));
    expect(old).toEqual([expect.objectContaining({ id: 1, folded: true })]);
    expect(open(old, 5, 'BTC', 'price', 2).cards).toEqual([expect.objectContaining({ id: 1, turn: 2, folded: false })]);
  });
  it('to\'liq ochiq karta doim bitta, yig\'ilgani ko\'pi bilan ikkita', () => {
    let cards: Card[] = [];
    for (const [i, s] of ['BTC', 'ETH', 'SOL', 'TON'].entries()) cards = open(cards, i + 1, s).cards;
    expect(cards.map((c) => c.about)).toEqual(['ETH', 'SOL', 'TON']);
    expect(cards.map((c) => c.folded)).toEqual([true, true, false]);
  });
  it('ma\'lumot kelmasa karta xatoni aytadi va yangi savolda ketadi', () => {
    const cards = fillCard(open([], 1).cards, 1);
    expect(cards[0].state).toBe('fail');
    expect(restCards(cards)).toEqual([]);
  });
});
