// Standart til — English (egasi 2026-12-23): yangi odamga English, avvaldan ishlatayotganga ko'rib yurgan tili.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLang, settleLang } from './index';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    get length() { return box.size; },
    key: (i: number) => [...box.keys()][i] ?? null,
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
  });
  vi.stubGlobal('navigator', { languages: ['uz-UZ'], language: 'uz-UZ' });
});
afterEach(() => vi.unstubAllGlobals());

describe('standart til', () => {
  it('yangi qurilmada English, telefon tili boshqa bo‘lsa ham', () => {
    expect(settleLang()).toBe('en');
    box.set('apex.device', '1'); // keyingi ochilishda ham almashib ketmaydi
    expect(settleLang()).toBe('en');
  });
  it('avvaldan ishlatayotgan odamning tili o‘zgarmaydi', () => {
    box.set('apex.device', '1');
    expect(settleLang()).toBe('uz');
  });
  it('tanlangan til saqlanadi', () => {
    box.set('voila.lang', 'ru');
    expect(settleLang()).toBe('ru');
    expect(readLang()).toBe('ru');
  });
});
