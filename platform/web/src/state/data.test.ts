import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

test('qulf paytida rad etilgan bo\'lim ochilgach qayta so\'raladi', async () => {
  const asked: string[] = [];
  let status = 423;
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout, clearTimeout });
  vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return { ok: status === 200, status, redirected: false, json: async () => ({}) }; });
  const { load, reloadAll } = await import('./data');
  await load('balance');
  status = 200;
  asked.length = 0;
  expect(await reloadAll()).toBe(true);
  expect(asked).toContain('./api/balance');
  expect(asked).not.toContain('./api/control');   // so'ralmagan bo'lim keraksiz yuklanmaydi
});

test('server javob bermasa, yangilash muvaffaqiyatli deyilmaydi', async () => {
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout, clearTimeout });
  vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
  const { reloadAll } = await import('./data');
  expect(await reloadAll()).toBe(false);
});
