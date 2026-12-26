import { describe, expect, it } from 'vitest';
import { struggles } from './lite';

const run = (f: (i: number) => number) => Array.from({ length: 40 }, (_, i) => f(i));

describe('yengil rejim', () => {
  it('silliq telefonda yoqilmaydi', () => { expect(struggles(run(() => 16.7))).toBe(false); expect(struggles(run(() => 8.3))).toBe(false); });
  it('quvvat tejash (30 kadr cheklovi) sekinlik hisoblanmaydi', () => { expect(struggles(run((i) => 33.3 + (i % 3) * 0.4))).toBe(false); });
  it('ulgurmayotgan telefonda yoqiladi', () => { expect(struggles(run((i) => 28 + (i % 5) * 9))).toBe(true); expect(struggles(run(() => 52))).toBe(true); });
});
