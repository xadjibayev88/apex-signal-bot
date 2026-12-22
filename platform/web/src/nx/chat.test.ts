import { describe, expect, it } from 'vitest';
import { lastId, merge, startsGroup, type ChatMsg } from './chat';

const m = (id: number, uid = 1, at = id * 1000, extra: Partial<ChatMsg> = {}): ChatMsg => ({ id, uid, nick: `n${uid}`, admin: false, text: `t${id}`, at, mine: false, reply: null, ...extra });

describe('chat', () => {
  it('takrorlarsiz va tartib bilan birlashtiradi', () => {
    const cur = [m(3), m(5)];
    expect(merge(cur, [m(5), m(4), m(6)]).map((x) => x.id)).toEqual([3, 4, 5, 6]);
    expect(merge([m(3)], [m(1), m(2)]).map((x) => x.id)).toEqual([1, 2, 3]);
  });
  it("o'zgarish bo'lmasa massivni almashtirmaydi (qayta chizilmaydi)", () => {
    const cur = [m(3), m(5)];
    expect(merge(cur, [m(3), m(5)], [99])).toBe(cur);
    expect(merge(cur, [])).toBe(cur);
  });
  it('yashirilgan xabarni olib tashlaydi', () => {
    expect(merge([m(3), m(5)], [m(5)], [5]).map((x) => x.id)).toEqual([3]);
  });
  it('admin uchun shikoyat soni yangilanadi', () => {
    expect(merge([m(3)], [m(3, 1, 3000, { reports: 2 })])[0].reports).toBe(2);
  });
  it('guruh: bir odam, 5 daqiqa ichida', () => {
    expect(startsGroup(undefined, m(1))).toBe(true);
    expect(startsGroup(m(1), m(2))).toBe(false);
    expect(startsGroup(m(1, 2), m(2))).toBe(true);
    expect(startsGroup(m(1, 1, 0), m(2, 1, 400_000))).toBe(true);
    expect(lastId([])).toBe(0);
  });
});
