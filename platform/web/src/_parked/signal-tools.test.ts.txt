import { describe, expect, it } from 'vitest';
import { calc } from './SignalTools';

describe('pozitsiya kalkulyatori', () => {
  it('xavf asosida hajm, yelka va TP foydasini hisoblaydi (SHORT)', () => {
    const o = calc({ balance: 100, riskPct: 2, entry: 0.12, stop: 0.1272, maxLev: 20 })!;
    expect(o.side).toBe('SHORT');
    expect(o.stopPct).toBeCloseTo(6, 5);
    expect(o.riskUsd).toBeCloseTo(2, 6);
    expect(o.notional).toBeCloseTo(33.333, 2);
    expect(o.leverage).toBe(8); // 0.5 / 0.06 = 8.3 → 8
    expect(o.margin).toBeCloseTo(4.1667, 3);
    expect(o.tps.map((t) => +t.r.toFixed(2))).toEqual([1, 2, 3]);
    expect(o.tps[0].profit).toBeCloseTo(2, 6);
  });
  it('signal TP larini oladi, teskari tomondagisini tashlaydi; balans yetmasa marjani cheklaydi', () => {
    const o = calc({ balance: 10, riskPct: 50, entry: 100, stop: 99, maxLev: 5, targets: [102, 98] })!;
    expect(o.side).toBe('LONG');
    expect(o.leverage).toBe(5);
    expect(o.capped).toBe(true);
    expect(o.margin).toBe(10);
    expect(o.tps.map((t) => t.price)).toEqual([102]);
    expect(calc({ balance: 100, riskPct: 2, entry: 1, stop: 1, maxLev: 20 })).toBeNull();
  });
});
