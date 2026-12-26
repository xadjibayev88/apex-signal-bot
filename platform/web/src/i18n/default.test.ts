// Ilova doim standart tilda (English) ochiladi, odam o'zi boshqa til tanlamaguncha (egasi 2026-12-26: «ilova tili doim default bo'lsin har bir joyida»).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ownLang, readLang, settleLang } from './index';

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
  it('yangi va eski qurilmada bir xil: English, telefon yoki kompyuter tili boshqa bo\u2018lsa ham', () => {
    expect(settleLang()).toBe('en');
    box.clear();
    box.set('apex.device', '1');
    expect(settleLang()).toBe('en');
  });
  it('eski versiya o\u2018zi yozib qo\u2018ygan o\u2018zbekcha standartga qaytadi', () => {
    box.set('voila.lang', 'uz');
    expect(settleLang()).toBe('en');
    expect(readLang()).toBe('en');
  });
  it('odam o\u2018zi tanlagan til saqlanadi', () => {
    box.set('voila.lang', 'ru');
    expect(settleLang()).toBe('ru');
    ownLang();
    box.set('voila.lang', 'uz');
    expect(settleLang()).toBe('uz');
  });
});
