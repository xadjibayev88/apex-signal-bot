// Ko'rinish: yorug' (sukut, egasi 2026-12-22), tungi yoki telefon sozlamasiga qarab.
// `data-theme` doim 'dark' qoladi — u ilova TUZILISHINI (Aurora qatlami) belgilaydi; ranglarni `data-skin` almashtiradi
// (ui/tokens.css). Shuning uchun ikkala ko'rinishda joylashuv bir xil.
import { flushSync } from 'react-dom';
import { reducedMotion } from './reduce-motion';

export type ThemePref = 'light' | 'dark' | 'auto';
export type Skin = 'light' | 'dark';
export const SKIN_EVENT = 'apex:skin';
/** Fon rasmining tepasi va pasti (ui/fon-*.webp) — telefon va Telegram panellari shu rangda, chok bilinmaydi. */
export const SKIN_BG: Record<Skin, string> = { light: '#E0EDFB', dark: '#2A447F' };
export const SKIN_FOOT: Record<Skin, string> = { light: '#D6E8FB', dark: '#0C2038' };
const KEY = 'apex.skin'; // eski 'salut.theme' ishlatilmaydi: u boshqa mavzular davridan qolgan
const mq = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'auto' ? v : 'light';
  } catch {
    return 'light';
  }
}

export const resolveSkin = (p: ThemePref, systemDark: boolean): Skin => (p === 'auto' ? (systemDark ? 'dark' : 'light') : p);
export const currentSkin = (): Skin => (document.documentElement.dataset.skin === 'dark' ? 'dark' : 'light');

export function applyTheme(p: ThemePref = themePref()) {
  const skin = resolveSkin(p, !!mq()?.matches);
  document.documentElement.dataset.skin = skin;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SKIN_BG[skin]);
  window.dispatchEvent(new Event(SKIN_EVENT));
}

export function setThemePref(p: ThemePref) {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* saqlanmasa ham shu sessiyada ishlaydi */
  }
  applyTheme(p);
}

/** Kun va tun almashishi: yangi ko'rinish bosilgan joydan suvdagi halqadek yoyiladi. Yangi fon avval ochib olinadi — oq chaqnash
 *  bo'lmaydi. Brauzer bilmasa yoki «kam harakat»da — darhol almashadi. */
export async function revealTheme(p: ThemePref, at: { x: number; y: number }): Promise<void> {
  const next = resolveSkin(p, !!mq()?.matches);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (next === currentSkin() || !doc.startViewTransition || reducedMotion()) return setThemePref(p);
  const im = new Image();
  im.src = `./ui/fon-${next === 'dark' ? 'tun' : 'kun'}.webp`;
  await Promise.race([im.decode().catch(() => undefined), new Promise((r) => window.setTimeout(r, 600))]);
  const html = document.documentElement;
  html.dataset.reveal = '1';
  const vt = doc.startViewTransition(() => flushSync(() => setThemePref(p)));
  const r = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
  vt.ready.then(() => html.animate(
    { clipPath: [`circle(12px at ${at.x}px ${at.y}px)`, `circle(${r}px at ${at.x}px ${at.y}px)`] },
    { duration: 620, easing: 'cubic-bezier(.45, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => undefined);
  await vt.finished.catch(() => undefined);
  delete html.dataset.reveal;
}

/** Ilova ochilganda: ko'rinishni qo'llash va «Avto»da telefon sozlamasini kuzatish. */
export function initTheme() {
  applyTheme();
  mq()?.addEventListener?.('change', () => themePref() === 'auto' && applyTheme());
}
