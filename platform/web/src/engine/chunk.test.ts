import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isStaleChunk, reloadIfStale } from './chunk';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

const stale = new TypeError('Failed to fetch dynamically imported module: https://x/assets/Shop-a1.js');

describe('eski bo\'lak fayli', () => {
  it('Chrome, Safari va CSS xatolarini taniydi, oddiy xatoni emas', () => {
    expect(isStaleChunk(stale)).toBe(true);
    expect(isStaleChunk(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunk(new Error('Unable to preload CSS for /assets/Shop-a1.css'))).toBe(true);
    expect(isStaleChunk(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isStaleChunk(null)).toBe(false);
  });
  it('bir daqiqada faqat bir marta yangilanadi (aylanib qolmaydi)', () => {
    const reload = vi.fn();
    expect(reloadIfStale(stale, 1_000_000, reload)).toBe(true);
    expect(reloadIfStale(stale, 1_030_000, reload)).toBe(false);
    expect(reloadIfStale(stale, 1_061_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('internet yo\'q bo\'lsa yangilamaydi', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const reload = vi.fn();
    expect(reloadIfStale(stale, 1_000_000, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
