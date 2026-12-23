// Ulashiladigan havolalar: t.me/<bot>?startapp=<bo'lim> — Telegram bo'lim nomini start_param sifatida beradi.
// Faqat shu ro'yxatdagi bo'limlar ochiladi: begona qiymat e'tiborsiz qoladi va hech qayerga olib ketmaydi.
import { tgInitData } from './telegram';

const PAGES = ['signals', 'market', 'wallet', 'stats', 'profile'] as const;
export type LaunchPage = (typeof PAGES)[number];

export function launchPage(raw: string | null | undefined): LaunchPage | null {
  const v = (raw ?? '').trim().toLowerCase();
  return PAGES.find((p) => p === v) ?? null;
}

/** start_param uch joydan kelishi mumkin: manzil (?tgWebAppStartParam), manzil #qismi yoki initData. */
export function startParam(search: string, hash: string, initData: string): string | null {
  return new URLSearchParams(search).get('tgWebAppStartParam')
    ?? new URLSearchParams(hash.replace(/^#/, '')).get('tgWebAppStartParam')
    ?? new URLSearchParams(initData).get('start_param');
}

/** Ilova chizilishidan oldin bir marta: sahifa yangilansa foydalanuvchi turgan bo'limida qoladi. */
export function applyLaunch(): void {
  try {
    if (/^#\//.test(location.hash)) return;             // bo'lim allaqachon tanlangan (bot tugmasi yoki yangilash)
    const p = launchPage(startParam(location.search, location.hash, tgInitData()));
    if (p) history.replaceState(null, '', `${location.pathname}#/${p}`);
  } catch { /* havola buzuq — bosh sahifa ochiladi */ }
}

/** Shu Telegram hisobining raqami (initData imzosini server tekshiradi, bu yerda faqat solishtirish uchun). */
export function tgUserId(initData: string = tgInitData()): number | null {
  try {
    const id = (JSON.parse(new URLSearchParams(initData).get('user') ?? '{}') as { id?: number }).id;
    return typeof id === 'number' ? id : null;
  } catch {
    return null;
  }
}
