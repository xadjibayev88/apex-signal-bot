import { describe, expect, it } from 'vitest';
import { blocked, levOf, maxAmount, stopLoss } from './vmath';

const g = { tp: 0, status: 'open', price: 100, stop: 98, targets: [102, 104], side: 'LONG' as const };
const v = { free: 100, minMargin: 1, maxOpen: 5, trades: [] };

describe('virtual savdo', () => {
  it('eng katta summa komissiya bilan bo\'sh qoldiqdan oshmaydi', () => {
    for (const free of [100, 37.41, 5, 1.2]) for (const lev of [1, 10, 20]) {
      const a = maxAmount(free, lev, 0.04);
      expect(a * (1 + lev * 0.0004)).toBeLessThanOrEqual(free);
      expect(free - a * (1 + lev * 0.0004)).toBeLessThan(0.03);
    }
    expect(maxAmount(0, 20, 0.04)).toBe(0);
  });
  it('stop zarari server bilan bir xil', () => {
    expect(stopLoss(20, 10, 100, 98, 0.04)).toBeCloseTo(4 + 0.0004 * (200 + 196), 6);
    expect(stopLoss(20, 10, 100, 102, 0.04)).toBeCloseTo(4 + 0.0004 * (200 + 204), 6);
  });
  it('yelka chegaradan oshmaydi', () => expect(levOf({ leverage: 50 }, { maxLeverage: 20 })).toBe(20));
  it('kech qolgan yoki joy yo\'q signal ochilmaydi', () => {
    expect(blocked(g, v)).toBeNull();
    expect(blocked({ ...g, tp: 1, status: 'tp1' }, v)).toMatch(/kech/);
    expect(blocked({ ...g, price: 97 }, v)).toMatch(/oralig/);
    expect(blocked({ ...g, side: 'SHORT', stop: 102, targets: [98] }, v)).toBeNull();
    expect(blocked({ ...g, side: 'SHORT', stop: 102, targets: [98], price: 97 }, v)).toMatch(/oralig/);
    expect(blocked(g, { ...v, free: 0.5 })).toMatch(/yetarli/);
    expect(blocked(g, { ...v, trades: Array.from({ length: 5 }, () => ({ open: true })) as never })).toMatch(/5 ta/);
  });
});
