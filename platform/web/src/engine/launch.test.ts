import { describe, expect, it } from 'vitest';
import { launchPage, startParam, tgUserId } from './launch';

describe('ishga tushirish havolasi', () => {
  it("faqat ma'lum bo'limlarni ochadi", () => {
    expect(launchPage('stats')).toBe('stats');
    expect(launchPage(' WALLET ')).toBe('wallet');
    for (const bad of ['admin', '../api', 'javascript:alert(1)', '', null]) expect(launchPage(bad)).toBeNull();
  });
  it("start_param'ni uch joydan ham topadi", () => {
    expect(startParam('?tgWebAppStartParam=stats', '', '')).toBe('stats');
    expect(startParam('', '#tgWebAppData=x&tgWebAppStartParam=market', '')).toBe('market');
    expect(startParam('', '', 'start_param=profile&hash=1')).toBe('profile');
    expect(startParam('', '#/signals', '')).toBeNull();
  });
  it("Telegram hisobi raqamini o'qiydi", () => {
    expect(tgUserId('user=' + encodeURIComponent('{"id":42}'))).toBe(42);
    expect(tgUserId('user=buzuq')).toBeNull();
    expect(tgUserId('')).toBeNull();
  });
});
