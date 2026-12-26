import { describe, expect, it } from 'vitest';
import { framesFor, lasted, moveOf, roi, signed } from './ladder';
import { taps } from './taps';

const H = 3_600_000;
describe('signal foizlari', () => {
  it('haqiqiy foiz yelka bilan: Long va Short', () => {
    expect(roi(moveOf(72.605, 69.147, true) * 20)).toBe('+100%');
    expect(roi(moveOf(70.876, 69.147, true) * 20)).toBe('+50.0%');
    expect(roi(moveOf(67.418, 69.147, true) * 20)).toBe('−50.0%');
    expect(roi(moveOf(95, 100, false) * 10)).toBe('+50.0%');
  });
  it("ishora: nolda yo'q, minus tipografik", () => {
    expect([signed(0.04), signed(-0.04), signed(24.94), signed(-50.2), signed(3.75, 2)]).toEqual(['0.0', '0.0', '+24.9', '−50.2', '+3.75']);
  });
});
describe('yopilgan signal grafigi', () => {
  const now = Date.UTC(2026, 11, 26, 12);
  it('yaqinda va tez yopilgan — mayin shamlar', () => { const f = framesFor(now - 7 * H, now - 5 * H, now); expect(f.first).toBe('5m'); expect(f.list.map((x) => x[0])).toEqual(['5m', '15m', '1h']); });
  it('uzoq davom etgan — yirikroq shamlar', () => { expect(framesFor(now - 40 * H, now - H, now).first).toBe('1h'); expect(framesFor(now - 30 * H, now - 10 * H, now).first).toBe('15m'); });
  it("eski signal grafikka sig'adigan oraliqda ochiladi", () => { const f = framesFor(now - 20 * 24 * H, now - 19 * 24 * H, now); expect(f.first).toBe('4h'); expect(f.list.map((x) => x[0])).toEqual(['4h']); });
  it("juda eski bo'lsa ham bo'sh qolmaydi", () => { expect(framesFor(now - 90 * 24 * H, now - 89 * 24 * H, now).list.length).toBe(1); });
  it('davomiyligi', () => { expect([lasted(25 * 60_000), lasted(2 * H), lasted(19.5 * H), lasted(27 * H), lasted(48 * H)]).toEqual(['25 daqiqa', '2 soat', '19 soat 30 daqiqa', '1 kun 3 soat', '2 kun']); });
});
describe('ikki marta bosish', () => {
  const a = { at: 1000, x: 100, y: 100 };
  it('tez va bir joyda — ha', () => { expect(taps(a, { at: 1200, x: 108, y: 96 })).toBe(true); });
  it("sekin, uzoqda yoki birinchi marta — yo'q", () => { expect(taps(a, { at: 1500, x: 100, y: 100 })).toBe(false); expect(taps(a, { at: 1200, x: 200, y: 100 })).toBe(false); expect(taps(null, a)).toBe(false); });
});
