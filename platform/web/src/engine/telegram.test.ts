import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url).pathname, 'utf8');
const code = html.match(/<script>\s*\/\/ Telegram Mini App([\s\S]*?)<\/script>/)![0].replace(/<\/?script>/g, '');
const DATA = 'query_id=AA&user=%7B%22id%22%3A7%7D&auth_date=1&hash=ff';

/** index.html dagi Telegram skriptini bitta ochilish sifatida ishga tushiradi. */
function open(hash: string, session: Record<string, string>, win: Record<string, unknown> = {}) {
  const added: { src?: string }[] = [], w: Record<string, unknown> = { ...win };
  const store = { getItem: (k: string) => session[k] ?? null, setItem: (k: string, v: string) => { session[k] = v; } };
  new Function('window', 'location', 'sessionStorage', 'document', code)(w, { hash, search: '' }, store, { createElement: () => ({}), head: { appendChild: (x: object) => added.push(x) } });
  return { data: w.__tgInitData, sdk: added.some((s) => s.src?.includes('telegram-web-app')) };
}

describe('Telegram ichida kirish o\'z-o\'zidan', () => {
  it('birinchi ochilishda ma\'lumot manzildan olinadi, sahifa yangilansa saqlangani ishlaydi', () => {
    const session = {};
    expect(open(`#tgWebAppData=${encodeURIComponent(DATA)}&tgWebAppVersion=9.1&tgWebAppPlatform=android`, session)).toEqual({ data: DATA, sdk: true });
    expect(open('#/signals', session)).toEqual({ data: DATA, sdk: true }); // yangi versiya chiqib, sahifa qayta yuklandi
  });
  it('oddiy brauzerda Telegram skripti yuklanmaydi', () => {
    expect(open('#/signals', {})).toEqual({ data: undefined, sdk: false });
  });
  it('Telegram oynasida ma\'lumot kelmagan bo\'lsa ham skript yuklanadi', () => {
    expect(open('#/signals', {}, { TelegramWebviewProxy: {} })).toEqual({ data: undefined, sdk: true });
  });
});

describe('kirish tugmasi', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('o\'zi chiqqan odam sahifa yangilanganda qaytadan kiritilmaydi', async () => {
    const box = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
    const { wentOut } = await import('./telegram');
    expect(wentOut()).toBe(false);
    wentOut(true);
    expect(wentOut()).toBe(true);
    wentOut(false);
    expect(wentOut()).toBe(false);
  });
  it('Telegram ichida bot ilovani tark etmasdan, brauzerda tg:// orqali ochiladi', async () => {
    const { openBot } = await import('./telegram');
    const link = vi.fn(), loc = { href: '' };
    vi.stubGlobal('location', loc);
    vi.stubGlobal('window', { Telegram: { WebApp: { openTelegramLink: link } }, TelegramWebviewProxy: {} });
    openBot('Apexory_bot', 'login_x');
    expect(link).toHaveBeenCalledWith('https://t.me/Apexory_bot?start=login_x');
    vi.stubGlobal('window', {});
    openBot('Apexory_bot', 'login_x');
    expect(loc.href).toBe('tg://resolve?domain=Apexory_bot&start=login_x');
  });
  it('pastki klaviatura tugmasidan ochilganda ham Telegram ichidaligi bilinadi (hisob ma\'lumoti bo\'lmasa ham)', async () => {
    const { inTgShell } = await import('./telegram');
    const box = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => box.get(k) ?? null });
    vi.stubGlobal('window', {});
    expect(inTgShell()).toBe(false); // oddiy brauzer
    box.set('__telegram__initParams', JSON.stringify({ tgWebAppPlatform: 'tdesktop', tgWebAppVersion: '9.1' }));
    expect(inTgShell()).toBe(true);
    box.clear();
    vi.stubGlobal('window', { TelegramWebviewProxy: {} });
    expect(inTgShell()).toBe(true);
  });
  it('ilova o\'zini hisob bilan qayta ochadi: skript bo\'lsa u orqali, bo\'lmasa to\'g\'ridan-to\'g\'ri; brauzerda — hech narsa', async () => {
    const { reopenAsMain } = await import('./telegram');
    const link = vi.fn(), post = vi.fn();
    vi.stubGlobal('window', { Telegram: { WebApp: { openTelegramLink: link } }, TelegramWebviewProxy: { postEvent: post } });
    expect(reopenAsMain('Apexory_bot', 'wallet')).toBe(true);
    expect(link).toHaveBeenCalledWith('https://t.me/Apexory_bot?startapp=wallet');
    vi.stubGlobal('window', { TelegramWebviewProxy: { postEvent: post } });
    expect(reopenAsMain('Apexory_bot')).toBe(true);
    expect(post).toHaveBeenCalledWith('web_app_open_tg_link', '{"path_full":"/Apexory_bot?startapp=signals"}');
    vi.stubGlobal('window', {});
    expect(reopenAsMain('Apexory_bot')).toBe(false);
  });
  it('qayta ochish yordam bermasa, ilova aylanib qolmaydi: o\'n daqiqada bir marta', async () => {
    const { mayHop } = await import('./telegram');
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
    const t = 1_798_300_000_000;
    expect([mayHop(t), mayHop(t + 5000), mayHop(t + 9 * 60_000), mayHop(t + 11 * 60_000)]).toEqual([true, false, false, true]);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('yopiq'); } });
    expect(mayHop(t)).toBe(false); // xotira yopiq: aylanib qolmaslik uchun umuman urinilmaydi
  });
});
