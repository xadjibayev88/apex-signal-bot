import { describe, expect, it } from 'vitest';
import { todayPnl } from './Dashboard';

describe('todayPnl', () => {
  const now = new Date(2026, 11, 21, 15, 0, 0);
  const today = new Date(2026, 11, 21, 9, 0, 0).getTime();
  const yesterday = new Date(2026, 11, 20, 23, 0, 0).getTime();
  it('faqat bugungi haqiqiy savdo natijalarini qo\'shadi', () => {
    const h = [
      { kind: 'pnl' as const, amount: 12.4, status: 'ok', created: today },
      { kind: 'pnl' as const, amount: -2.4, status: 'ok', created: today },
      { kind: 'pnl' as const, amount: 50, status: 'ok', created: yesterday },
      { kind: 'deposit' as const, amount: 100, status: 'ok', created: today },
      { kind: 'pnl' as const, amount: 99, status: 'rejected', created: today },
    ];
    expect(todayPnl(h, now)).toBeCloseTo(10);
  });
  it('tarix yo\'q bo\'lsa null qaytaradi', () => {
    expect(todayPnl(undefined, now)).toBeNull();
    expect(todayPnl([], now)).toBe(0);
  });
});
