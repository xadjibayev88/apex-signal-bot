import { describe, expect, it } from 'vitest';
import { reach } from './fold';

describe('ovozli oynaning yig\'ilishi', () => {
  it('aylana avval butun ekranni qoplaydi', () => {
    const w = 390, h = 844, r = reach(195, 740, w, h);
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) expect(Math.hypot(x - 195, y - 740)).toBeLessThanOrEqual(r + 1e-9);
    expect(r).toBeCloseTo(Math.hypot(195, 740), 5);
  });
});
