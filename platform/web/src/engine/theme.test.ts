import { describe, expect, it } from 'vitest';
import { resolveSkin } from './theme';

describe('resolveSkin', () => {
  it('tanlangan ko‘rinish telefon sozlamasidan ustun', () => {
    expect(resolveSkin('light', true)).toBe('light');
    expect(resolveSkin('dark', false)).toBe('dark');
  });
  it('avto — telefon sozlamasi', () => {
    expect(resolveSkin('auto', true)).toBe('dark');
    expect(resolveSkin('auto', false)).toBe('light');
  });
});
