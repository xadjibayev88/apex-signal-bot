import { describe, expect, it } from 'vitest';
import { cardArt, detectBank } from './banks';

describe('detectBank', () => {
  it('Humo, Uzcard va DUO kartalarini bank bo\'yicha topadi', () => {
    expect(detectBank('9860030112345678')?.name).toBe('Agrobank');
    expect(detectBank('8600490012345678')?.name).toBe('Kapitalbank');
    expect(detectBank('5614685812345678')?.name).toBe('Ipoteka-bank');
    expect(detectBank('9860601234567890')?.name).toBe('Uzum Bank');
  });
  it('Visa/Mastercard BIN oraliqlarini tushunadi', () => {
    expect(detectBank('4278330000000000')?.name).toBe('Kapitalbank');
    expect(detectBank('4187810000000000')?.name).toBe('Agrobank');
    expect(detectBank('5321540000000000')?.name).toBe('Milliy bank');
  });
  it('noma\'lum yoki qisqa raqamda null', () => {
    expect(detectBank('8600991234')).toBeNull();
    expect(detectBank('9860')).toBeNull();
  });
});


it('Ipak Visa Platinum BIN 485470 shows the platinum card', () => {
  expect(detectBank('4854700248595138')?.id).toBe('ipak');
  expect(cardArt('4854700248595138', 'visa')).toBe('card-ipak-visa-platinum.webp');
});
