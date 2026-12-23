import { describe, expect, it } from 'vitest';
import { place, series, smooth, sample } from './chart';
import { estimate, fromBot, payload } from './copy';

const now = Date.parse('2026-12-22T12:00:00Z');
const wallet = Array.from({ length: 90 }, (_, i) => ({ d: new Date(now - (89 - i) * 86400e3).toISOString().slice(0, 10), v: 100 + i }));

describe('series', () => {
  it('davr uzunligi va oldingi kun yakuni', () => {
    const p = { ok: true, connected: true, wallet, equity: [{ t: now - 3600e3, v: 5 }, { t: now - 30 * 3600e3, v: 4 }] };
    expect(series(p, 'week', now)).toHaveLength(8);
    expect(series(p, 'all', now)).toHaveLength(90);
    expect(series(p, 'day', now)).toEqual([{ t: now - 3600e3, v: 5 }]);
  });
  it('to‘liq bo‘lmagan tarixda equity o‘lchovlariga qaytadi, xatoda bo‘sh', () => {
    expect(series({ ok: true, connected: true, wallet: [], equity: [{ t: now - 86400e3 * 2, v: 1 }] }, 'week', now)).toHaveLength(1);
    expect(series({ ok: false, connected: true }, 'week', now)).toEqual([]);
  });
});

describe('smooth/place', () => {
  it('tekis va qisqa qatorlar NaN bermaydi', () => {
    expect(smooth(place([5, 5, 5], 300, 100))).not.toContain('NaN');
    expect(smooth([[0, 0]])).toBe('');
  });
  it('egri chiziq qiymatlar oralig‘idan chiqmaydi', () => {
    const ys = [...smooth(place([0, 0, 10, 10, 3], 300, 100, 0)).matchAll(/-?\d+\.\d+ (-?\d+\.\d+)/g)].map((m) => +m[1]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
  });
});

describe('nusxa hisobi', () => {
  const c = { ...fromBot(undefined), mode: 'pct' as const, sizePct: 10, leverage: 20, maxPositions: 3 };
  it('marja, pozitsiya va stopdagi zarar', () => {
    expect(estimate(c, 1000, 2.5)).toEqual({ margin: 100, notional: 2000, loss: 50, lossPct: 5, allPct: 15, over: false });
    expect(estimate({ ...c, mode: 'fixed', fixedUsdt: 2000 }, 1000, 2.5)?.over).toBe(true);
    expect(estimate(c, null, 2.5)).toBeNull();
    expect(estimate(c, 1000, null)?.loss).toBeNull();
  });
  it('serverga faqat ma’lum maydonlar ketadi', () => {
    expect(Object.keys(payload(c)).sort()).toEqual(['breakeven', 'dailyLossPct', 'fixedUsdt', 'leverage', 'margin', 'maxExposure', 'maxPositions', 'mode', 'sizePct', 'slipPct', 'sources', 'symbolMode', 'symbols']);
  });
});

describe('sample', () => {
  it('chekka nuqtalar saqlanadi, oraliq chiziqli', () => {
    expect(sample([0, 10], 3)).toEqual([0, 5, 10]);
    expect(sample([4, 8, 2], 3)).toEqual([4, 8, 2]);
    const s = sample([1, 9, 3, 7], 48);
    expect(s).toHaveLength(48);
    expect([s[0], s[47]]).toEqual([1, 7]);
    expect(Math.max(...s)).toBeLessThanOrEqual(9);
  });
});
