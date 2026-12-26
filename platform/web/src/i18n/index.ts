// Interfeys tillari. Manba tili — o'zbekcha (kodda yozilgan matnlar). Boshqa tilda DOM'dagi matnlar
// lug'at bo'yicha almashtiriladi: aniq moslik yoki shablon ({0}, {1} — o'zgaruvchi qismlar).
// Lug'atlar (src/i18n/locales/*.json) scripts/i18n-extract.mjs + scripts/i18n-translate.mjs bilan yaratiladi.
// Kurs mazmuni (so'z/gap tarjimalari) hozircha o'zbekcha qoladi.

export type Lang = 'uz' | 'ru' | 'en' | 'tr' | 'kk' | 'ky';

export const LANGUAGES: readonly { id: Lang; name: string; flag: string }[] = [
  { id: 'uz', name: "O'zbekcha", flag: '🇺🇿' },
  { id: 'ru', name: 'Русский', flag: '🇷🇺' },
  { id: 'en', name: 'English', flag: '🇬🇧' },
  { id: 'tr', name: 'Türkçe', flag: '🇹🇷' },
  { id: 'kk', name: 'Қазақша', flag: '🇰🇿' },
  { id: 'ky', name: 'Кыргызча', flag: '🇰🇬' },
];

const KEY = 'voila.lang';
const EVENT = 'voila:lang';
const loaders = import.meta.glob<Record<string, string>>('./locales/*.json', { import: 'default' });

/** Standart til — English. Odam o'zi boshqa til tanlamaguncha ilova hamma qurilmada doim shu tilda (egasi 2026-12-26). */
export const DEFAULT_LANG: Lang = 'en';
/** Tilni odamning o'zi tanlaganini bildiradi (i18n/choose.ts). */
const OWN = 'apex.lang.own';
const TITLE_UZ = "Apexory — kripto signallari";
const TITLE = "Apexory — crypto signals";

export function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY) as Lang | null;
    if (v && LANGUAGES.some((l) => l.id === v)) return v;
  } catch {
    /* saqlash bloklangan */
  }
  return DEFAULT_LANG;
}

/** Til yozilmagan bo'lsa — standart til. Eski versiya avvalgi foydalanuvchilarga o'zbekchani o'zi yozib qo'ygan: odam tanlamagan bo'lsa u ham standartga qaytadi.
 *  index.html boshidagi skript ham shu qoida bilan til faylini oldindan so'raydi. */
export function settleLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (!v || (v === 'uz' && localStorage.getItem(OWN) !== '1')) localStorage.setItem(KEY, DEFAULT_LANG);
  } catch {
    /* saqlash bloklangan */
  }
  return readLang();
}
/** Odam tilni o'zi tanladi: endi shu til qoladi. */
export function ownLang(): void {
  try { localStorage.setItem(OWN, '1'); } catch { /* saqlash bloklangan */ }
}

// ---------- Tarjimon ----------

type Pattern = { re: RegExp; out: string; anchor: string };
let current: Lang = 'uz';
let raw = new Map<string, string>();
let exact = new Map<string, string>();
let patterns: Pattern[] = [];

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lug'atdan aniq va shablon jadvallarini quradi (sof funksiya — testlanadi). */
export function compile(dict: Record<string, string>): { exact: Map<string, string>; patterns: Pattern[] } {
  const ex = new Map<string, string>();
  const pats: Pattern[] = [];
  for (const [src, out] of Object.entries(dict)) {
    if (!out) continue;
    const k = norm(src);
    if (/\{\d+\}/.test(k)) {
      const parts = k.split(/(\{\d+\})/);
      const statics = parts.filter((p) => !/^\{\d+\}$/.test(p));
      const anchor = statics.reduce((a, b) => (b.trim().length > a.length ? b.trim() : a), '');
      if (anchor.length < 2) continue;
      const order: number[] = [];
      const unit = /^\{0\} (daqiqa|soat|kun|soniya|oy)$/.test(k); // «{0} kun» istalgan gap oxiriga emas, faqat songa mos kelsin
      const body = parts.map((p) => {
        const m = /^\{(\d+)\}$/.exec(p);
        if (m) { order.push(Number(m[1])); return unit ? '([\\d.,]+)' : '(.*?)'; }
        return esc(p).replace(/ /g, '\\s+');
      }).join('');
      // guruh raqamlari shablondagi {n} tartibiga moslanadi
      const re = new RegExp(`^${body}$`, 's');
      pats.push({ re, out: out.replace(/\{(\d+)\}/g, (_, n) => `\u0000${order.indexOf(Number(n))}\u0000`), anchor });
    } else ex.set(k, out);
  }
  // uzunroq shablonlar birinchi — aniqrog'i ustun
  pats.sort((a, b) => b.anchor.length - a.anchor.length);
  return { exact: ex, patterns: pats };
}

/** Bitta matnni tarjima qiladi (bosh/oxirgi bo'sh joylar saqlanadi). Mos kelmasa — null. */
export function translateText(text: string, tables = { exact, patterns }, depth = 0): string | null {
  const core = norm(text);
  if (!core || !/\p{L}/u.test(core)) return null;
  const lead = /^\s*/.exec(text)![0] ? ' ' : '';
  const trail = /\s*$/.exec(text)![0] ? ' ' : '';
  const hit = tables.exact.get(core);
  if (hit !== undefined) return lead + hit.trim() + trail;
  if (core.length > 500) return null;
  const items = core.split(', '); // nomlar ro'yxati: «Muallif signallari, 15M avto-signal»
  if (items.length > 1 && items.every((x) => tables.exact.has(x))) return lead + items.map((x) => tables.exact.get(x)!.trim()).join(', ') + trail;
  for (const p of tables.patterns) {
    if (!core.includes(p.anchor)) continue;
    const m = p.re.exec(core);
    if (!m) continue;
    const out = p.out.replace(/\u0000(\d+)\u0000/g, (_, i) => {
      const v = m[Number(i) + 1] ?? '';
      return tables.exact.get(norm(v)) ?? (depth < 2 && v.includes(' ') ? translateText(v, tables, depth + 1) : null) ?? v; // ichki qism ham gap bo'lishi mumkin (masalan xato sababi)
    });
    return lead + out.trim() + trail;
  }
  return null;
}

// ---------- DOM ----------

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const src = new WeakMap<Node, { src: string; out: string }>();
const srcAttr = new WeakMap<Element, Map<string, { src: string; out: string }>>();
let observer: MutationObserver | null = null;
let busy = false;

const SKIP = 'script, style, textarea, code, [data-no-i18n], [translate="no"], [contenteditable="true"]';
// Brauzerning o'z closest() — ota elementlarni JS siklida aylanishdan ancha tez.
const skip = (el: Element | null): boolean => !el || el.closest(SKIP) !== null;
// textarea ichidagi yozuv foydalanuvchiniki, lekin uning placeholder'i bizniki.
const skipAttrs = (el: Element): boolean => skip(el.tagName === 'TEXTAREA' && !el.hasAttribute('data-no-i18n') ? el.parentElement : el);

// Bir xil matn ko'p marta uchraydi (qayta chizishlarda) — natija keshlanadi.
let cache = new Map<string, string | null>();
const cachedTranslate = (text: string): string | null => {
  let r = cache.get(text);
  if (r === undefined) {
    r = translateText(text);
    if (cache.size > 5000) cache.clear();
    cache.set(text, r);
  }
  return r;
};

function applyText(node: Text) {
  const val = node.nodeValue ?? '';
  const rec = src.get(node);
  // React matnni yangilagan bo'lsa (bizning chiqishimizdan farqli) — bu yangi manba
  const source = rec && val === rec.out ? rec.src : val;
  if (current === 'uz') {
    if (rec && val === rec.out && val !== rec.src) node.nodeValue = rec.src;
    src.delete(node);
    return;
  }
  if (skip(node.parentElement)) return;
  const t = cachedTranslate(source);
  if (t === null) { src.delete(node); return; }
  src.set(node, { src: source, out: t });
  if (val !== t) node.nodeValue = t;
}

function applyAttrs(el: Element) {
  let map = srcAttr.get(el);
  for (const a of ATTRS) {
    const val = el.getAttribute(a);
    if (val === null) continue;
    const rec = map?.get(a);
    const source = rec && val === rec.out ? rec.src : val;
    if (current === 'uz') {
      if (rec && val === rec.out && val !== rec.src) el.setAttribute(a, rec.src);
      map?.delete(a);
      continue;
    }
    if (skipAttrs(el)) continue;
    const t = cachedTranslate(source);
    if (t === null) continue;
    if (!map) srcAttr.set(el, (map = new Map()));
    map.set(a, { src: source, out: t.trim() });
    if (val !== t.trim()) el.setAttribute(a, t.trim());
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return applyText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (skip(el)) { if (el.tagName === 'TEXTAREA') applyAttrs(el); return; }
  applyAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) applyText(n as Text);
    else applyAttrs(n as Element);
  }
}

function startObserver() {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver((list) => {
    if (busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === 'characterData') applyText(m.target as Text);
        else if (m.type === 'attributes') applyAttrs(m.target as Element);
        else m.addedNodes.forEach(walk);
      }
    } finally {
      busy = false;
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

async function loadDict(lang: Lang): Promise<Record<string, string>> {
  if (lang === 'uz') return {};
  const load = loaders[`./locales/${lang}.json`];
  return load ? await load() : {};
}

/** Tilni o'rnatadi: lug'atni yuklab, butun sahifani qayta tarjima qiladi. */
export async function setLang(lang: Lang, save = true): Promise<void> {
  const dict = await loadDict(lang);
  ({ exact, patterns } = compile(dict));
  raw = new Map(Object.entries(dict).map(([k, v]) => [norm(k), v]));
  cache = new Map();
  current = lang;
  if (save) {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* e'tiborsiz */
    }
  }
  document.documentElement.lang = lang;
  startObserver();
  busy = true;
  try {
    walk(document.body);
    document.title = lang === 'uz' ? TITLE_UZ : TITLE;
  } finally {
    busy = false;
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: lang }));
}

/** Ilova ishga tushganda: saqlangan til lug'atini yuklaydi (o'zbekcha bo'lsa — darhol). */
export function initI18n(): Promise<void> {
  const lang = settleLang();
  document.documentElement.lang = lang;
  if (lang !== 'uz') return setLang(lang, false);
  document.title = TITLE_UZ;
  return Promise.resolve();
}

export const currentLang = () => current;

/** Lug'atdagi matnning o'zi ({0} belgilari bilan) — <T> uchun. */
// Bir so'z ikki ma'noda bo'lsa kalitga izoh qo'shiladi: «Kirish|narx» (o'zbekchada izoh ko'rinmaydi).
const plain = (s: string) => s.replace(/\|\p{L}+$/u, '');
export const lookup = (s: string): string => (current === 'uz' ? plain(s) : raw.get(norm(s)) || plain(s));

/** DOM'ga chiqmaydigan matnlar uchun: Telegram oynalari, AI savoli, birikma satrlar. */
export const tr = (s: string): string => (current === 'uz' ? s : translateText(s)?.trim() ?? s);

// Ko'p telefon va brauzerda qozoq/qirg'iz sana formati yo'q (inglizcha chiqib qoladi): raqam va soat ruscha formatda, oy nomlari shu yerda.
const LOCALE: Record<Lang, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-GB', tr: 'tr-TR', kk: 'ru-RU', ky: 'ru-RU' };
export const locale = (): string => LOCALE[current];
const MONTHS: Partial<Record<Lang, string[]>> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
  ky: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
};
const SHORT: Partial<Record<Lang, string[]>> = {
  uz: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'],
  kk: ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел'],
  ky: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
};
/** «5-dekabr 2026», «5 декабря 2026 г.», «5 December 2026». */
export function dateText(d: Date, year = false): string {
  const names = MONTHS[current];
  if (names) return `${d.getDate()}${current === 'kk' ? ' ' : '-'}${names[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
}
/** Oyning qisqa nomi (0–11). */
export const monthShort = (m: number): string => SHORT[current]?.[m] ?? new Date(2026, m, 15).toLocaleDateString(locale(), { month: 'short' });
export const LANG_EVENT = EVENT;
