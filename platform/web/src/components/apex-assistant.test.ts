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
