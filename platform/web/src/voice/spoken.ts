// O'zbekcha suhbatda raqamlar AI'ga tayyor so'z bilan beriladi (2026-12-26): model raqamni o'zi o'qiganda ba'zan xona tashlab
// ketadi — 87 334 dollarni «sakkiz ming yetti yuz o'ttiz to'rt» deb aytgan. Boshqa tillarda raqamning o'zi ketadi. Ikkalasi birga
// berilmaydi: model unda ikki marta aytadi. Suhbat tilini modelning o'zi har vosita bilan yuboradi (`lang`, app/voice.py).
// Qaysi son nima ekani kalit nomidan bilinadi: …_usd — narx, …_usdt — hisobdagi pul, …_percent — foiz.

const ONES = ['', 'bir', 'ikki', 'uch', "to'rt", 'besh', 'olti', 'yetti', 'sakkiz', "to'qqiz"];
const TENS = ['', "o'n", 'yigirma', "o'ttiz", 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', "to'qson"];
const GROUPS = ['', 'ming', 'million', 'milliard', 'trillion', 'kvadrillion'];

const upTo999 = (n: number): string => [n > 99 ? `${ONES[Math.floor(n / 100)]} yuz` : '', TENS[Math.floor((n % 100) / 10)], ONES[n % 10]].filter(Boolean).join(' ');

/** Butun son so'z bilan: 87300 → «sakson yetti ming uch yuz». */
export function whole(n: number): string {
  if (n < 1) return 'nol';
  const out: string[] = [];
  for (let i = 0, rest = Math.round(n); rest > 0; i += 1, rest = Math.floor(rest / 1000)) {
    if (rest % 1000) out.unshift([upTo999(rest % 1000), GROUPS[i]].filter(Boolean).join(' '));
  }
  return out.join(' ');
}

/** O'ndan birgacha: 1.2 → «bir butun o'ndan ikki», 1.5 → «bir yarim», 3 → «uch». */
export function tenths(v: number): string {
  const n = Math.round(v * 10), d = Math.floor(n / 10), t = n % 10;
  if (!t) return whole(d);
  if (t === 5) return d ? `${whole(d)} yarim` : 'yarim';
  return `${whole(d)} butun o'ndan ${ONES[t]}`;
}

/** Quloqqa yengil bo'lsin: katta narx yuzlikkacha yaxlitlanadi (aniq raqam kartada turibdi), hisobdagi pul — dollargacha aniq. */
function eased(v: number, exact: boolean): number {
  if (v < 100) return v;
  const step = exact || v < 1000 ? 1 : v < 10_000 ? 10 : 100;
  return Math.round(v / step) * step;
}

function dollars(v: number): string {
  if (v >= 100) return `${whole(v)} dollar`;
  const cents = Math.round(v * 100);
  if (v >= 1) return [`${whole(Math.floor(cents / 100))} dollar`, cents % 100 ? `${whole(cents % 100)} sent` : ''].filter(Boolean).join(' ');
  if (v >= 0.01) return `${tenths(v * 100)} sent`;
  return v === 0 ? 'nol dollar' : ''; // sentning ulushlari: so'zda faqat chalkashtiradi, model raqamning o'zini aytadi
}

const digits = (v: number): string => v.toLocaleString('en-US', { maximumSignificantDigits: v >= 100_000 ? 9 : 6 });
const minus = (v: number, text: string): string => (v < 0 && text ? `minus ${text}` : text);

export function money(v: number, uz: boolean, exact = false): string {
  const a = eased(Math.abs(v), exact);
  return (uz && minus(v, dollars(a))) || `${v < 0 ? '-' : ''}$${digits(a)}`;
}

export function percent(v: number, uz: boolean): string {
  const a = Math.abs(v);
  if (a < 0.05) return uz ? "deyarli o'zgarmagan" : '0%';
  if (uz) return minus(v, `${a >= 100 ? whole(a) : tenths(a)} foiz`);
  return `${a >= 100 ? digits(Math.round(v)) : Number(v.toFixed(1))}%`;
}

const KINDS: [RegExp, (v: number, uz: boolean) => string][] = [
  [/_billion_usd$/, (v, uz) => (uz ? `${whole(v * 1e9)} dollar` : `$${digits(v)} billion`)],
  [/_usd$/, (v, uz) => money(v, uz)],
  [/_usdt$/, (v, uz) => money(v, uz, true)],
  [/_percent$/, percent],
];

/** Vosita javobidagi hamma narx, pul va foizni suhbat tilida aytishga tayyor qilib yozadi. */
export function spoken<T>(value: T, uz: boolean, key = ''): unknown {
  if (Array.isArray(value)) return value.map((x) => spoken(x, uz, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, spoken(v, uz, k)]));
  if (typeof value !== 'number' || !Number.isFinite(value)) return value;
  return KINDS.find(([name]) => name.test(key))?.[1](value, uz) ?? value;
}
