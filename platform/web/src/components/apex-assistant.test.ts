import { describe, expect, it } from 'vitest';
import { routeAsk } from './ApexAssistant';

describe('Ziyo savdo yordamchisi — so‘rovni bo‘limga yo‘naltirish', () => {
  it('kalit so‘zlar bo‘yicha bo‘limni topadi', () => {
    expect(routeAsk('BTC signal bormi')).toBe('signals');
    expect(routeAsk('risk hisobla')).toBe('calc');
    expect(routeAsk('haftalik natijalarim')).toBe('stats');
    expect(routeAsk('balansim qancha')).toBe('wallet');
    expect(routeAsk('Premium obuna')).toBe('premium');
    expect(routeAsk('profil sozlamalari')).toBe('profile');
    expect(routeAsk('Покажи сигналы')).toBe('signals');
  });
  it('tushunilmagan so‘rovga null qaytaradi', () => {
    expect(routeAsk('ob-havo qanday')).toBeNull();
  });
});

import { offlineAnswer } from './ApexAssistant';
import { parseAnswer } from '../shared/ziyo/ZiyoCard';

describe('Apex aqli — javobdagi bo‘lim teglari va zaxira javob', () => {
  it('{{go:id}} teglarini ajratib, matndan olib tashlaydi', () => {
    expect(parseAnswer('Stop-loss — zararni cheklash. {{go:calc}}')).toEqual({ text: 'Stop-loss — zararni cheklash.', go: ['calc'] });
    expect(parseAnswer('Yozilmoqda {{go:sig')).toEqual({ text: 'Yozilmoqda', go: [] });
  });
  it('kalit bo‘lmasa so‘rovni bo‘limga yo‘naltiradi', () => {
    expect(offlineAnswer('risk hisobla')).toContain('{{go:calc}}');
    expect(offlineAnswer('ob-havo qanday')).not.toContain('{{go:');
  });
});
