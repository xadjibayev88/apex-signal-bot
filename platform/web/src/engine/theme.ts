// Kunduzgi / tungi rejim. «auto» — telefon sozlamasiga qarab (kunduzi yorug', kechasi qorong'i).
export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'salut.theme';

export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    // Sukut bo'yicha tungi «Aurora Obscura» rejimi (2026-12-21); «auto» (telefon sozlamasi) faqat foydalanuvchi o'zi tanlasa.
    return v === 'light' || v === 'dark' || v === 'auto' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

// Aurora Obsidian (egasi 2026-12-22): ilova faqat tungi mavzuda. Saqlangan «light»/«auto» tanlovi endi ishlatilmaydi.
function resolve(_p: ThemePref): 'light' | 'dark' {
  return 'dark';
}

export function applyTheme(p: ThemePref = themePref()) {
  const t = resolve(p);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F6F7FB' : '#090B14');
}

export function setThemePref(p: ThemePref) {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* saqlanmasa ham bo'ladi */
  }
  applyTheme(p);
}

/** Ilova ochilganda: mavzuni qo'llash va telefon sozlamasi o'zgarsa kuzatish. */
export function initTheme() {
  applyTheme();
  window.matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change', () => themePref() === 'auto' && applyTheme());
}
