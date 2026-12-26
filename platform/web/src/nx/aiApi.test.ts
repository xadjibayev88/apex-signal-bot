import { describe, expect, it } from 'vitest';
import { GO_LABEL, offlineAnswer, routeAsk, splitAnswer } from './aiApi';

describe('yozma Apex AI: so‘rovni bo‘limga yo‘naltirish', () => {
  it('kalit so‘zlar bo‘yicha bo‘limni topadi', () => {
    expect(routeAsk('BTC signal bormi')).toBe('signals');
    expect(routeAsk('haftalik natijalarim')).toBe('stats');
    expect(routeAsk('balansim qancha')).toBe('wallet');
    expect(routeAsk('Premium obuna')).toBe('premium');
    expect(routeAsk('profil sozlamalari')).toBe('profile');
    expect(routeAsk('Покажи сигналы')).toBe('signals');
  });
  it('tushunilmagan so‘rovga null qaytaradi', () => {
    expect(routeAsk('ob-havo qanday')).toBeNull();
  });
  it('risk kalkulyatori ilovada yo‘q: hech qayerda taklif qilinmaydi (egasi 2026-12-26)', () => {
    expect(routeAsk('risk hisobla')).toBeNull();
    expect(Object.keys(GO_LABEL)).toEqual(['signals', 'stats', 'wallet', 'profile']);
    expect(offlineAnswer('risk kalkulyatorini och')).not.toMatch(/calc|risk|kalkul/);
  });
});

describe('javobdagi bo‘lim teglari va zaxira javob', () => {
  it('{{go:id}} teglarini ajratib, matndan olib tashlaydi', () => {
    expect(splitAnswer('Signallar ochiq. {{go:signals}}')).toEqual({ text: 'Signallar ochiq.', go: ['signals'] });
    expect(splitAnswer('Yozilmoqda {{go:sig')).toEqual({ text: 'Yozilmoqda', go: [] });
  });
  it('kalit bo‘lmasa so‘rovni bo‘limga yo‘naltiradi', () => {
    expect(offlineAnswer('haftalik natija')).toContain('{{go:stats}}');
    expect(offlineAnswer('ob-havo qanday')).not.toContain('{{go:');
  });
});
