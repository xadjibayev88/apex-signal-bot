import { describe, expect, it } from 'vitest';
import { atPrice, coin, left, levelError, track, type Pos } from './control';

const P: Pos = { symbol: 'BTCUSDT', side: 'LONG', amt: 2, entry: 100, mark: 110, pnl: 20, roe: 50, lev: 5, size: 220, margin: 40, cross: false, liq: 80, liqPct: 27, left: 1, near: false, hedge: false, known: true, stop: 90, takes: [115, 120], funding: 0.01, nextFunding: 0 };
const S: Pos = { ...P, side: 'SHORT', mark: 95, liq: 120, stop: 105, takes: [90, 80] };
const at = (p: Pos) => Object.fromEntries(track(p).map((q) => [q.k, q.x]));

describe('control', () => {
  it('long va short bir xil o\'qiladi: chapda likvidatsiya, o\'ngda TP', () => {
    expect(at(P)).toEqual({ liq: 0, stop: 0.25, entry: 0.5, tp: 1, mark: 0.75 });
    expect(at(S)).toEqual({ liq: 0, stop: 0.375, entry: 0.5, tp: 1, mark: 0.625 });
  });
  it('yo\'q darajalar chizilmaydi', () => {
    expect(track({ ...P, liq: null, stop: null, takes: [] }).map((q) => q.k)).toEqual(['entry', 'mark']);
    expect(track({ ...P, liq: null, stop: null, takes: [], mark: 100 }).every((q) => q.x === 0.5)).toBe(true);
  });
  it('stop natijasi tomonga qarab', () => { expect(atPrice(P, 90)).toBe(-20); expect(atPrice(S, 105)).toBe(-10); });
  it('TP/SL tekshiruvi', () => {
    expect(levelError(P, 95, 130)).toBe('');
    expect(levelError(P, 111, null)).toContain('past');
    expect(levelError(P, 79, null)).toContain('likvidatsiya');
    expect(levelError(P, null, 109)).toContain('yuqori');
    expect(levelError(S, 94, null)).toContain('yuqori');
    expect(levelError(P, NaN, null)).toContain("noto'g'ri");
  });
  it('vaqt va nom', () => { expect(left(3_900_000, 0)).toBe('1 soat 5 daqiqa'); expect(left(-5, 0)).toBe('0 daqiqa'); expect(coin('1000PEPEUSDT')).toBe('1000PEPE'); });
});
