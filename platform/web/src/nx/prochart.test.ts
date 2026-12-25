import { describe, expect, it } from 'vitest';
import { clampRange, decimalsOf, legendOf, toBars, withLive } from './prochart';

describe('ProChart hisobi', () => {
  it('qatorlarni sham qiladi: soniya, soat mintaqasi, takror va buzuq qatorlarsiz', () => {
    const b = toBars([[1_000_000, 1, 3, 0.5, 2, 9], [1_000_000, 1, 1, 1, 1], [1_900_000, 2, 2, 2, NaN], [1_900_000, 2, 1.9, 2.1, 2.5]], 300);
    expect(b).toHaveLength(2);
    expect(b[0]).toEqual({ time: 1000 + 18_000, open: 1, high: 3, low: 0.5, close: 2, volume: 9 });
    expect(b[1]).toMatchObject({ high: 2.5, low: 2, volume: 0 }); // yuqori/past ochilish va yopilishni qamrab oladi
  });
  it('jonli narx faqat oxirgi shamni suradi, boshqa bozor narxini rad etadi', () => {
    const b = toBars([[0, 1, 1, 1, 1], [60_000, 100, 101, 99, 100]], 0);
    expect(withLive(b, 103)[1]).toMatchObject({ close: 103, high: 103, low: 99 });
    expect(withLive(b, 103)[0]).toBe(b[0]);
    expect(withLive(b, 180)).toBe(b);
    expect(withLive(b, null)).toBe(b);
  });
  it('masshtab kirish, TP va SL ni qamrab oladi', () => {
    expect(clampRange({ priceRange: { minValue: 10, maxValue: 12 } }, { lo: 8, hi: 11 })?.priceRange).toEqual({ minValue: 8, maxValue: 12 });
    expect(clampRange(null, { lo: 1, hi: 2 })).toBeNull();
  });
  it('kasr xonalari narxga mos', () => {
    expect([49_602.7, 150, 3.12, 0.05824, 0.0000123, 0].map(decimalsOf)).toEqual([2, 2, 4, 6, 8, 2]);
  });
  it('izoh qatori foizni ishora bilan beradi', () => {
    expect(legendOf({ open: 100, high: 104, low: 99, close: 98 }, 5)).toMatchObject({ up: false, pct: '−2.00%' });
  });
});
