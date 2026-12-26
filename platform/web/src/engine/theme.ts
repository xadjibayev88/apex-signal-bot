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
/** Keng ekran (kompyuter): fonning yotiq nusxasi olinadi, telefonniki cho'zilib xiralashmasin. Shu shart index.html, ui/tokens.css
    va app/static/shisha.css da ham bor. */
export const WIDE_WALL = '(min-width: 900px) and (orientation: landscape)';
const wideNow = (): boolean => !!window.matchMedia?.(WIDE_WALL).matches;
export const wallSrc = (skin: Skin, wide = wideNow()): string => {
  const file = `${skin === 'dark' ? 'tun' : 'kun'}.webp`;
  return wide ? `./ui/fon-keng-${file}` : `./ui/fon-${file}`;
};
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

/** Tugma shuncha ms yuradi (ui/SkinToggle.tsx). Sahifa yorug'ligi shu vaqtning ichida so'nadi yoki yoyiladi: [boshlanishi, davomi]. */
export const SKIN_MS = 1250;
const LIGHT: Record<Skin, readonly [number, number]> = { dark: [70, 640], light: [430, 680] };
/** Yorug'lik chegarasining yumshoqligi, px (ui/base.css dagi niqob bilan bir xil). */
const SOFT = 240;
const WARM_LIMIT_MS = 500;
/** Ikkinchi ko'rinishning foni va yorug'ligi oldindan tayyorlansin: almashganda hech narsa kutilmaydi. */
export const WARM_EVENT = 'apex:skin-warm';

let warmed: Promise<unknown> | null = null;
/** Ikkala ko'rinishning rasmlarini ochib qo'yadi (rejim tugmasi ekranga chiqqanda chaqiriladi). */
export function warmSkins(): Promise<unknown> {
  if (warmed) return warmed;
  window.dispatchEvent(new Event(WARM_EVENT));
  const all = [wallSrc('light'), wallSrc('dark'), ...['qirra', 'raqam', 'raqam-pos', 'raqam-neg'].flatMap((n) => ['kun', 'tun'].map((k) => `./ui/${n}-${k}.webp`))];
  return (warmed = Promise.all(all.map((src) => { const im = new Image(); im.src = src; return im.decode().catch(() => undefined); })));
}

/** Kun va tun almashishi. Tungi rejimda sahifadagi yorug'lik `at` nuqtasiga yig'ilib so'nadi, kunduzgida o'sha yerdan yoyiladi.
 *  Og'ir hisob (hamma rangning almashishi) harakat boshlanishidan OLDIN tugaydi, keyin faqat ikki tayyor surat ustida yorug'lik yuradi —
 *  shuning uchun qotish ko'rinmaydi. `start` — harakat boshlanadigan lahza. Brauzer bilmasa yoki «kam harakat»da darhol almashadi. */
export async function revealTheme(p: ThemePref, at: { x: number; y: number }, { start = () => undefined, delay }: { start?: () => void; delay?: number } = {}): Promise<void> {
  const next = resolveSkin(p, !!mq()?.matches), html = document.documentElement;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (next === currentSkin() || !doc.startViewTransition || reducedMotion() || html.dataset.reveal) { setThemePref(p); start(); return; }
  await Promise.race([warmSkins(), new Promise((r) => window.setTimeout(r, WARM_LIMIT_MS))]);
  const night = next === 'dark', lite = html.classList.contains('lite');
  html.dataset.reveal = night ? 'tun' : 'kun';
  html.style.setProperty('--nx', `${Math.round(at.x)}px`);
  html.style.setProperty('--ny', `${Math.round(at.y)}px`);
  const vt = doc.startViewTransition(() => flushSync(() => setThemePref(p)));
  // Doim yorug' surat ustida turadi: tunga o'tganda u kichrayadi, kunga o'tganda kattalashadi
  await vt.ready.then(() => {
    const far = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y)) + SOFT;
    const [wait, ms] = LIGHT[next], sizes = night ? [`${far}px`, '0px'] : ['0px', `${far}px`];
    html.animate(
      // Kuchsiz telefonda ham o'sha yorug'lik doirasi yuradi, faqat chegarasi yumshoq niqobsiz (yengilroq)
      lite ? { clipPath: sizes.map((r) => `circle(${r} at ${at.x}px ${at.y}px)`) } : { '--nur': sizes },
      { delay: delay ?? wait, duration: ms, fill: 'both', easing: night ? 'cubic-bezier(.42, 0, .3, 1)' : 'cubic-bezier(.5, 0, .4, 1)', pseudoElement: `::view-transition-${night ? 'old' : 'new'}(root)` },
    );
  }).catch(() => undefined);
  start();
  await vt.finished.catch(() => undefined);
  delete html.dataset.reveal;
}

/** Ilova ochilganda: ko'rinishni qo'llash va «Avto»da telefon sozlamasini kuzatish. */
export function initTheme() {
  applyTheme();
  mq()?.addEventListener?.('change', () => themePref() === 'auto' && applyTheme());
}
