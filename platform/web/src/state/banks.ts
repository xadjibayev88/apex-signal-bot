// O'zbekiston banklari BIN (karta boshi) jadvali — egasi bergan ro'yxat (2026-12-11).
// Uzcard 8600 XX, Uzcard DUO 5614 68XX, Humo 9860 XX, Visa/Mastercard 6 xonali BIN.
// Eng uzun mos keladigan prefiks g'olib. Ranglar karta rasmini chizish uchun (bank uslubiga yaqin).
export interface Bank { id: string; name: string; c1: string; c2: string; logo?: string; wide?: boolean }

export const BANKS: Record<string, Bank> = {
  ipoteka: { id: 'ipoteka', name: 'Ipoteka-bank', c1: '#1F8A4C', c2: '#0B5130' },
  sqb: { id: 'sqb', name: 'SQB', c1: '#2459B5', c2: '#0F2F6E' },
  agro: { id: 'agro', name: 'Agrobank', c1: '#13A04A', c2: '#0A5E2B' },
  asaka: { id: 'asaka', name: 'Asakabank', c1: '#1B4C9C', c2: '#0A2452' },
  brb: { id: 'brb', name: 'BRB', c1: '#2B4EA8', c2: '#13265E' },
  xalq: { id: 'xalq', name: 'Xalq banki', c1: '#0F8B4E', c2: '#06502B' },
  nbu: { id: 'nbu', name: 'Milliy bank', c1: '#1556B8', c2: '#0A2D6B' },
  hamkor: { id: 'hamkor', name: 'Hamkorbank', c1: '#3DAE3A', c2: '#136B1E', logo: 'hamkor.svg', wide: true },
  ipak: { id: 'ipak', name: "Ipak Yo'li", c1: '#A3214A', c2: '#5E0E28' },
  kapital: { id: 'kapital', name: 'Kapitalbank', c1: '#2A2C33', c2: '#0B0C0F', logo: 'kapital.svg' },
  aloqa: { id: 'aloqa', name: 'Aloqabank', c1: '#1584D1', c2: '#0A4A80' },
  turon: { id: 'turon', name: 'Turonbank', c1: '#1E5E96', c2: '#0C3155' },
  infin: { id: 'infin', name: 'InfinBank', c1: '#7B3AA8', c2: '#3F1660' },
  mkbank: { id: 'mkbank', name: 'Mikrokreditbank', c1: '#1A8457', c2: '#0B4A30' },
  trast: { id: 'trast', name: 'Trastbank', c1: '#1D4486', c2: '#0A1F45' },
  ofb: { id: 'ofb', name: 'Orient Finans', c1: '#4DA8E0', c2: '#145A92', logo: 'ofb.svg' },
  aab: { id: 'aab', name: 'Asia Alliance', c1: '#3557B5', c2: '#14245E', logo: 'aab.svg' },
  davr: { id: 'davr', name: 'Davr Bank', c1: '#13923F', c2: '#06401C', logo: 'davr.svg' },
  universal: { id: 'universal', name: 'Universal bank', c1: '#2468C0', c2: '#0F356E' },
  tenge: { id: 'tenge', name: 'Tenge Bank', c1: '#15B0A6', c2: '#0A6660' },
  anor: { id: 'anor', name: 'Anorbank', c1: '#9A2148', c2: '#4A0B22', logo: 'anor.svg' },
  tbc: { id: 'tbc', name: 'TBC Bank', c1: '#20B5EA', c2: '#0B5E8C' },
  uzum: { id: 'uzum', name: 'Uzum Bank', c1: '#7A1FFF', c2: '#3A0A9A', logo: 'uzum.svg' },
  avo: { id: 'avo', name: 'AVO bank', c1: '#5B3BF6', c2: '#26158A' },
  octo: { id: 'octo', name: 'Octobank', c1: '#F37A2A', c2: '#A1400B' },
  monix: { id: 'monix', name: 'Monix', c1: '#86C9B5', c2: '#4F9C86' },
};

// [bank, Uzcard 8600XX, Uzcard DUO 561468XX (bir nechta), Humo 9860XX]
const LOCAL: [string, string | null, string[], string | null][] = [
  ['ipoteka', '33', ['12', '58'], '01'],
  ['sqb', '03', ['16'], '02'],
  ['agro', '04', ['01', '38'], '03'],
  ['asaka', '13', ['30', '54'], '04'],
  ['brb', '09', ['04', '28'], '06'],
  ['xalq', '06', ['02'], '08'],
  ['nbu', '02', ['14'], '12'],
  ['hamkor', '12', ['03'], '16'],
  ['ipak', '14', ['07'], '17'],
  ['kapital', '49', ['11'], '19'],
  ['aloqa', '31', ['08'], '20'],
  ['turon', '11', ['05'], '21'],
  ['infin', '57', ['15'], '23'],
  ['mkbank', '05', ['06'], '24'],
  ['trast', '30', ['09'], '26'],
  ['ofb', '55', ['19'], '27'],
  ['aab', '53', ['17'], '28'],
  ['davr', '51', ['13'], '29'],
  ['universal', '48', ['10'], '30'],
  ['tenge', '60', ['27'], '31'],
  ['anor', '61', ['31'], '32'],
  ['tbc', null, [], '35'],
  ['uzum', null, [], '60'],
];

// Visa / Mastercard 6 xonali BIN'lar («a-b» — oraliq).
const INTL: [string, string[]][] = [
  ['kapital', ['414084', '427831-427834', '460472', '499893', '526098', '539717']],
  ['nbu', ['414381', '414382', '479091', '479092', '491664', '532154']],
  ['sqb', ['409662', '409782', '417440', '424233', '531158', '540687']],
  ['agro', ['418780-418782', '424232', '531160']],
  ['ipak', ['410312', '427830', '485470', '528959', '530120']],
  ['ipoteka', ['424215', '530570']],
  ['hamkor', ['423120', '533974']],
  ['asaka', ['427835', '531155', '548136']],
  ['ofb', ['410859', '410860', '528960']],
  ['xalq', ['409783', '419813']],
  ['trast', ['409784', '416675']],
  ['infin', ['419311']],
  ['aloqa', ['419525']],
  ['tbc', ['417655']],
  ['avo', ['410418', '535582']],
  ['octo', ['410439', '531163']],
];

const PREFIX: [string, string][] = [];
for (const [b, uz, duo, humo] of LOCAL) {
  if (uz) PREFIX.push([`8600${uz}`, b]);
  for (const d of duo) PREFIX.push([`561468${d}`, b]);
  if (humo) PREFIX.push([`9860${humo}`, b]);
}
for (const [b, list] of INTL) {
  for (const item of list) {
    const [a, z] = item.split('-');
    if (!z) PREFIX.push([a, b]);
    else for (let n = Number(a); n <= Number(z); n++) PREFIX.push([String(n), b]);
  }
}
PREFIX.sort((x, y) => y[0].length - x[0].length);

/** Karta raqami boshidan bankni topadi (6–8 raqam kiritilgach). Topilmasa — null. */
export function detectBank(digits: string): Bank | null {
  for (const [p, b] of PREFIX) if (digits.startsWith(p)) return BANKS[b];
  return null;
}

/** Bank uchun naqsh turi (0–4): har bankda o'z naqshi, bir xil bankda doim bir xil. */
export function bankPattern(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5;
}

/** Logotipi yo'q bank uchun bosh harflar (Ipak Yo'li → IY). */
export function bankInitials(name: string): string {
  return name.replace(/[-']/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

// Haqiqiy karta rasmlari (egasi yuborgan bank sayti skrinshotlaridan qirqilgan, 2026-12-11).
// Bank + to'lov tizimi bo'yicha variantlar; birinchisi — standart. Fayllar public/ ildizida.
const W = (b: string, n: string) => `card-${b}-${n}.webp`;
export const CARD_ART: Record<string, Partial<Record<string, string[]>>> = {
  ipak: {
    visa: ['visa-start', 'visa-platinum', 'visa-infinite', 'visa-infinite-sum', 'visa-pubg', 'woman-card', 'imkoniyatlar-visa-credit'].map((n) => W('ipak', n)),
    mastercard: ['mastercard-platinum', 'mastercard-virtual', 'mastercard-world-elite'].map((n) => W('ipak', n)),
    uzcard: [W('ipak', 'uzcard-duo')],
    humo: [W('ipak', 'humo')],
    unionpay: [W('ipak', 'unionpay-start'), W('ipak', 'unionpay-platinum')],
  },
  ipoteka: {
    humo: ['humo', 'student-humo', 'humo-visa', 'humo-mastercard'].map((n) => W('ipoteka', n)),
    uzcard: [W('ipoteka', 'uzcard')],
    visa: ['visa-classic', 'visa-gold', 'visa-platinum', 'humo-visa'].map((n) => W('ipoteka', n)),
    mastercard: ['mastercard-standard', 'mastercard-gold', 'humo-mastercard'].map((n) => W('ipoteka', n)),
  },
  infin: {
    visa: ['card-infin-visa-zero.svg', 'card-infin-visa-platinum-zero.svg', 'card-infin-black.svg'],
    uzcard: [W('infin', 'uzcard')],
    humo: [W('infin', 'humo')],
  },
  tbc: { visa: [W('tbc', 'salom-visa-platinum')] },
  monix: { visa: [W('monix', 'visa')] },
};

/** Bank va to'lov tizimi uchun karta rasmlari (bo'lmasa — bo'sh). */
// Aniq karta turi ma'lum BIN'lar: shu rasm birinchi (standart) bo'ladi.
const BIN_ART: Record<string, string> = {
  '485470': W('ipak', 'visa-platinum'), // Ipak Yo'li Visa Platinum (egasi kartasi, 2026-12-11)
};

export function artOptions(bankId: string | undefined, brand: string, digits = ''): string[] {
  const opts = (bankId && CARD_ART[bankId]?.[brand]) || [];
  const hit = BIN_ART[digits.slice(0, 6)];
  return hit && opts.includes(hit) ? [hit, ...opts.filter((o) => o !== hit)] : opts;
}

/** Karta uchun tanlangan (yoki standart) rasm. */
export function cardArt(digits: string, brand: string, chosen?: string): string | null {
  const opts = artOptions(detectBank(digits)?.id, brand, digits);
  if (!opts.length) return null;
  return chosen && opts.includes(chosen) ? chosen : opts[0];
}

/** Och rangli rasmlar — ustidagi yozuv to'q rangda bo'ladi. */
export const LIGHT_ART = new Set([W('tbc', 'salom-visa-platinum'), W('monix', 'visa')]);
