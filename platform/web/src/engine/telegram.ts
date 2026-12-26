// Telegram Mini App: kirish ma'lumoti (initData) Telegram URL'ning #tgWebAppData qismida keladi.
// index.html uni sahifa ochilishi bilan saqlab qo'yadi — Telegram skripti (telegram.org) sekin yoki
// umuman yuklanmasa ham ilova qotmaydi va avtomatik kirish ishlaydi.
type TgWebApp = { initData?: string; ready?: () => void; expand?: () => void; close?: () => void; openTelegramLink?: (u: string) => void; openLink?: (u: string, o?: { try_instant_view?: boolean }) => void };

export function tgWebApp(): TgWebApp | null {
  return (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp ?? null;
}

export function tgInitData(): string {
  if (typeof window === 'undefined') return '';
  const fromSdk = tgWebApp()?.initData;
  if (fromSdk) return fromSdk;
  return (window as unknown as { __tgInitData?: string }).__tgInitData ?? '';
}

export const inTelegram = (): boolean => !!tgInitData();

type Proxy = { postEvent?: (type: string, data: string) => void };
const proxy = (): Proxy | undefined => (window as unknown as { TelegramWebviewProxy?: Proxy }).TelegramWebviewProxy;

/** Telegram oynasi ichidamizmi. Botning pastki klaviatura tugmasidan ochilsa Telegram kim ekanini aytmaydi (initData bo'sh), lekin bu baribir Telegram. */
export function inTgShell(): boolean {
  if (tgInitData() || proxy()) return true;
  try {
    return !!(JSON.parse(sessionStorage.getItem('__telegram__initParams') || '{}') as { tgWebAppPlatform?: string }).tgWebAppPlatform;
  } catch {
    return false;
  }
}

/** Ilovani botning asosiy ilovasi qilib qayta ochadi (t.me/<bot>?startapp=…): u yerda Telegram kim ekanini aytadi va kirish o'zi bo'ladi. */
export function reopenAsMain(bot: string, page = 'signals'): boolean {
  const path = `/${bot}?startapp=${page}`, tg = tgWebApp();
  if (tg?.openTelegramLink) tg.openTelegramLink(`https://t.me${path}`);
  else if (proxy()?.postEvent) proxy()!.postEvent!('web_app_open_tg_link', JSON.stringify({ path_full: path }));
  else return false;
  return true;
}

const HOP = 'apex.hop', HOP_GAP_MS = 10 * 60_000;
/** Qayta ochish yordam bermagan bo'lsa ketma-ket takrorlanmasin: o'n daqiqada bir marta. */
export function mayHop(now = Date.now()): boolean {
  try {
    if (now - Number(localStorage.getItem(HOP) || 0) < HOP_GAP_MS) return false;
    localStorage.setItem(HOP, String(now));
    return true;
  } catch {
    return false;
  }
}

/** Botni ochadi: Telegram ichida — ilovani tark etmasdan, brauzerda — o'rnatilgan Telegram ilovasida. */
export function openBot(bot: string, start: string): void {
  const tg = tgWebApp();
  if (tg?.openTelegramLink && inTgShell()) return tg.openTelegramLink(`https://t.me/${bot}?start=${start}`);
  location.href = `tg://resolve?domain=${bot}&start=${start}`;
}

/** Boshqa saytni ochadi: Telegram ichida — ilova yopilmaydi, sayt ustida ochiladi. */
export function openSite(url: string): void {
  const tg = tgWebApp();
  if (tg?.openLink && inTelegram()) tg.openLink(url, { try_instant_view: true });
  else window.open(url, '_blank', 'noopener');
}

const OUT = 'apex.out';
/** Shu ochilishda odam o'zi chiqib ketgan: sahifa yangilansa ham o'z-o'zidan qaytadan kiritilmaydi, tugma bosilsa darhol kiradi. */
export function wentOut(set?: boolean): boolean {
  try {
    if (set === true) sessionStorage.setItem(OUT, '1');
    if (set === false) sessionStorage.removeItem(OUT);
    return sessionStorage.getItem(OUT) === '1';
  } catch {
    return false;
  }
}
