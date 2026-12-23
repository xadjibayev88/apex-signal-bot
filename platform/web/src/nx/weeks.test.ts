import { describe, expect, it } from 'vitest';
import { months, weeks } from './weeks';

const d = (s: string, net: number, n = 1, w = net > 0 ? 1 : 0) => ({ d: s, net, n, w });

describe('natija ustunlari', () => {
  it('kunlar dushanbadan haftalarga yig\'iladi', () => {
    const r = weeks([d('2026-12-07', 10), d('2026-12-13', -4), d('2026-12-14', 5)], new Date('2026-12-15T09:00:00'));
    expect(r.map((x) => [x.from.getDate(), x.to.getDate(), x.n, x.w, x.sum])).toEqual([[7, 13, 2, 1, 6], [14, 20, 1, 1, 5]]);
  });
  it('bo\'sh hafta o\'z o\'rnida nol bilan turadi, jami o\'zgarmaydi', () => {
    const rows = [d('2026-11-30', 20), d('2026-12-16', -7)];
    const r = weeks(rows, new Date('2026-12-23T09:00:00'));
    expect(r.map((x) => x.sum)).toEqual([20, 0, -7, 0]);
    expect(r.reduce((a, x) => a + x.sum, 0)).toBe(13);
  });
  it('faqat oxirgi haftalar, yozuv bo\'lmasa bo\'sh', () => {
    expect(weeks([d('2026-09-01', 1)], new Date('2026-12-23T09:00:00'))).toHaveLength(6);
    expect(weeks([])).toEqual([]);
  });
  it('oy ustuni oy boshi va oxirini biladi', () => {
    const [m] = months([{ m: '2026-02', n: 4, w: 3, sum: 12, wr: 75 }]);
    expect([m.from.getDate(), m.to.getDate(), m.to.getMonth(), m.sum]).toEqual([1, 28, 1, 12]);
  });
});
