import { describe, expect, it } from 'vitest';
import { softShape, squash } from './press';

describe('bosish yorug\'ligi', () => {
  const card = { left: 16, top: 100, right: 374, bottom: 500 };
  it('ro\'yxat qatori to\'rtburchak bo\'lib yonmaydi', () => {
    const s = softShape({ left: 16, top: 170, right: 374, bottom: 240 }, card, 20);
    expect(s.radius).toBe(20);
    expect([s.left, s.right]).toEqual([22, 368]); // karta chetidan ichkarida
  });
  it('birinchi va oxirgi qator kartaning yumaloq burchagidan chiqmaydi', () => {
    expect(softShape({ left: 16, top: 100, right: 374, bottom: 170 }, card, 20).top).toBe(106);
    expect(softShape({ left: 16, top: 430, right: 374, bottom: 500 }, card, 20).bottom).toBe(494);
  });
  it('past havola barmoq uchun bo\'yiga o\'sadi, yonlariga chiqadi', () => {
    const s = softShape({ left: 100, top: 20, right: 190, bottom: 38 }, null);
    expect([s.left, s.right, s.bottom - s.top, s.radius]).toEqual([90, 200, 36, 18]);
  });
  it('chetki bo\'shlig\'i yo\'q qatorda belgi yorug\'lik ichida qoladi', () => {
    expect(softShape({ left: 30, top: 170, right: 360, bottom: 232 }, { left: 30, top: 160, right: 360, bottom: 300 }, 0).left).toBe(30);
  });
  it('kichik tugma ko\'proq, keng karta butunicha botadi', () => {
    expect(squash(50, 50)).toEqual([1.09, 0.9]);
    expect(squash(340, 120)[0]).toBeLessThan(1);
  });
});
