// Ko'rinish: yorug' (sukut, egasi 2026-12-22), tungi yoki telefon sozlamasiga qarab.
// `data-theme` doim 'dark' qoladi — u ilova TUZILISHINI (Aurora qatlami) belgilaydi; ranglarni `data-skin` almashtiradi
// (nx/light.css). Shuning uchun ikkala ko'rinishda joylashuv bir xil.
export type ThemePref = 'light' | 'dark' | 'auto';
export type Skin = 'light' | 'dark';
export const SKIN_EVENT = 'apex:skin';
export const SKIN_BG: Record<Skin, string> = { light: '#F4F5FC', dark: '#090B14' };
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

/** Ilova ochilganda: ko'rinishni qo'llash va «Avto»da telefon sozlamasini kuzatish. */
export function initTheme() {
  applyTheme();
  mq()?.addEventListener?.('change', () => themePref() === 'auto' && applyTheme());
}
