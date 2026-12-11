// Foydalanuvchining o'z kartalari (yechib olish uchun). Faqat shu qurilmada saqlanadi, serverga yuborilmaydi;
// CVV hech qachon so'ralmaydi.
import { useEffect, useState } from 'react';

export type Brand = 'visa' | 'mastercard' | 'humo' | 'uzcard' | 'unionpay' | 'mir' | 'amex' | 'other';
export interface UserCard { id: string; brand: Brand; number: string; holder: string; exp: string; added: number; art?: string }

export const BRANDS: { id: Brand; label: string }[] = [
  { id: 'visa', label: 'Visa' },
  { id: 'mastercard', label: 'Mastercard' },
  { id: 'humo', label: 'Humo' },
  { id: 'uzcard', label: 'Uzcard' },
  { id: 'unionpay', label: 'UnionPay' },
  { id: 'mir', label: 'Mir' },
  { id: 'amex', label: 'Amex' },
  { id: 'other', label: 'Boshqa' },
];

const KEY = 'apex.cards';
const EVENT = 'apex:cards';

/** Karta raqamining boshidan (BIN) to'lov tizimini aniqlaydi. */
export function detectBrand(digits: string): Brand | null {
  if (/^9860/.test(digits)) return 'humo';
  if (/^(8600|5614|6262)/.test(digits)) return 'uzcard';
  if (/^220[0-4]/.test(digits)) return 'mir';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^62/.test(digits)) return 'unionpay';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(digits)) return 'mastercard';
  if (/^4/.test(digits)) return 'visa';
  return null;
}

export function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return digits.length > 0 && sum % 10 === 0;
}

export const formatNumber = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, '$1 ');
export const maskNumber = (digits: string) => `•••• ${digits.slice(-4)}`;

/** Xato bo'lsa — matn, to'g'ri bo'lsa — null. */
export function cardProblem(brand: Brand, digits: string, exp: string): string | null {
  const len = brand === 'amex' ? 15 : 16;
  if (brand !== 'other' && digits.length !== len) return `Karta raqami ${len} ta raqam bo'lishi kerak`;
  if (brand === 'other' && (digits.length < 12 || digits.length > 19)) return "Karta raqami noto'g'ri";
  if (['visa', 'mastercard', 'unionpay', 'mir', 'amex'].includes(brand) && !luhn(digits)) return "Karta raqami noto'g'ri — tekshirib qayta kiriting";
  const m = /^(\d{2})\/(\d{2})$/.exec(exp);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return 'Amal qilish muddatini OO/YY shaklida kiriting';
  const end = new Date(2000 + Number(m[2]), Number(m[1]), 1);
  if (end.getTime() < Date.now()) return "Karta muddati o'tgan";
  return null;
}

export function readCards(): UserCard[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((c) => c && typeof c.number === 'string') : [];
  } catch {
    return [];
  }
}

function write(cards: UserCard[]) {
  try { localStorage.setItem(KEY, JSON.stringify(cards)); } catch { /* saqlanmasa ham ishlaydi */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export const addCard = (c: Omit<UserCard, 'id' | 'added'>) =>
  write([{ ...c, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, added: Date.now() }, ...readCards().filter((x) => x.number !== c.number)]);
export const removeCard = (id: string) => write(readCards().filter((c) => c.id !== id));
/** Asosiy karta — ro'yxatda birinchi turadi va yechib olishda oldindan tanlanadi. */
export const setMainCard = (id: string) => { const all = readCards(); const c = all.find((x) => x.id === id); if (c) write([c, ...all.filter((x) => x.id !== id)]); };

export function useCards(): UserCard[] {
  const [cards, setCards] = useState(readCards);
  useEffect(() => {
    const on = () => setCards(readCards());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return cards;
}
