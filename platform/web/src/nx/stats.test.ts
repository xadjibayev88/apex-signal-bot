import { describe, expect, it } from 'vitest';
import { traded, type Portfolio } from '../state/data';
import { span } from './TradeStats';

const pf = (days: Portfolio['days']): Portfolio => ({ ok: true, connected: true, days });

describe('Natijalar taqvimi', () => {
  it('savdosiz hisob faol hisoblanmaydi', () => {
    expect(traded(undefined)).toBe(false);
    expect(traded(pf([{ d: '2026-12-01', net: 0, n: 0 }]))).toBe(false);
    expect(traded(pf([{ d: '2026-12-01', net: 0, n: 1 }]))).toBe(true);
    expect(traded(pf([{ d: '2026-12-01', net: -0.4, n: 0 }]))).toBe(true);
  });
  it('signal kunlari birinchisidan bugungacha uzluksiz', () => {
    const out = span([{ d: '2026-11-29', n: 1, w: 0, net: -87 }, { d: '2026-12-02', n: 2, w: 2, net: 60 }], new Date('2026-12-04T10:00:00'));
    expect(out.map((d) => d.d)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(out[3].net).toBe(60);
    expect(out[4]).toEqual({ d: '2026-12-03', net: 0, n: 0 });
    expect(span([])).toEqual([]);
  });
});
