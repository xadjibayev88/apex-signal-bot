// Signallar, natijalar va balans: serverdan olinadi, xotirada keshlanadi (sahifalar orasida qayta yuklanmaydi).
import { useEffect, useState } from 'react';
import type { Control } from '../nx/control';

export interface Sig {
  id: number;
  symbol: string;
  base: string;
  side: 'LONG' | 'SHORT';
  leverage: number;
  premium: boolean;
  locked: boolean;
  status: string;
  tp: number;
  result: number;
  created: number;
  closed: number | null;
  auto: boolean;
  icon: string | null;
  entry?: number;
  stop?: number;
  targets?: number[];
  stopPct?: number;
  price?: number | null;
  pnl?: number | null;
}
export interface Period { n: number; w: number; l: number; wr: number; sum: number; usd: number; best: number; worst: number }
export interface Stats {
  periods: Record<'day' | 'week' | 'month' | 'all', Period>;
  recent: { id: number; base: string; side: string; leverage: number; result: number; premium: boolean; closed: number; tp?: number }[];
  months?: { m: string; n: number; w: number; sum: number; wr: number }[];
  /** Signallar yopilgan kunlar (Toshkent), marjaga nisbatan % yig'indi. */
  days?: { d: string; n: number; w: number; net: number }[];
  dist?: { tp1: number; tp2: number; tp3: number; stop: number; be: number };
  spark: string;
  sparkUp: boolean;
  open: number;
  /** «$100 bilan boshlanganda» taxminiy hisobi: haqiqiy yopilgan signallardan, har signalga balansning sizePct % i. */
  sim?: { start: number; since: number | null; value: number; pct: number; low: number; n: number; sizePct: number };
  mine: { open: number; realized: number; unrealized: number; closed: number; winrate: number } | null;
}
export interface Balance {
  ok: boolean;
  connected: boolean;
  testnet?: boolean;
  error?: string;
  wallet?: number;
  available?: number;
  upnl?: number;
  equity?: number;
  /** USDT'dan boshqa aktivlar (faqat ko'rsatish uchun). */
  other?: Record<string, number>;
  exposure?: { long: number; short: number; gross: number; net: number; lev: number; n: number; top: { symbol: string; share: number } | null };
  positions?: { symbol: string; side: string; amt: number; entry: number; mark: number; pnl: number; lev: number }[];
}

export interface PfPeriod { net: number; pnl: number; fees: number; funding: number; fills: number; green: number; red: number }
/** Binance daromad tarixi: sof natija (PnL + komissiya + funding), kunlar va hisob tarixi. */
export interface Portfolio {
  ok: boolean;
  connected: boolean;
  error?: string;
  periods?: Record<'day' | 'week' | 'month' | 'all', PfPeriod>;
  days?: { d: string; net: number; n: number }[];
  /** Kun oxiridagi hamyon balansi (to'liq tarix bo'lmasa bo'sh). */
  wallet?: { d: string; v: number }[];
  /** Soatlik equity o'lchovlari. */
  equity?: { t: number; v: number }[];
  complete?: boolean;
  otherFees?: boolean;
  /** 90 kunlik yopilgan savdolar tahlili (komissiya va funding'siz). */
  trades?: { n: number; w: number; l: number; avgWin: number | null; avgLoss: number | null; pf: number | null; best: number | null; worst: number | null; dd: number;
    symbols: { s: string; pnl: number; n: number; w: number }[]; last: { s: string; t: number; pnl: number }[] };
}
export type StratId = 'manual' | 'auto';
export interface Strategy {
  id: StratId; open: number; since: number | null; leverage: number | null; coins: string[];
  n: number; w: number; l: number; wr: number | null; avg: number | null; avgWin: number | null; avgLoss: number | null;
  pf: number | null; ret: number; dd: number; curve: number[]; holdH: number | null; long: number; short: number;
}
export interface Strategies {
  strategies: Strategy[];
  auto: { enabled: boolean; timeframe: string; dailyMax: number; stopPct: number | null; tpR: number[]; ema: number[] };
}

/** Hisobda so'nggi 90 kunda birorta savdo natijasi bormi. */
export const traded = (p: Portfolio | undefined) => !!p?.ok && !!p.days?.some((d) => d.n > 0 || Math.abs(d.net) > 0.004);

/** Virtual hisob: $100 virtual mablag', haqiqiy bozor narxida, birjaga chiqmaydi (app/virtual.py). */
export interface VTrade { id: number; signal: number; base: string; side: 'LONG' | 'SHORT'; leverage: number; margin: number; entry: number; price: number; stop: number; tp: number; open: boolean; pnl: number; pct: number; note: string; created: number; closed: number | null }
export interface Virtual {
  start: number; round: number; equity: number; free: number; used: number; upnl: number; maxOpen: number; minMargin: number; feePct: number; maxLeverage: number;
  canReset: boolean; n: number; w: number; l: number; fees: number; curve: { t: number; v: number }[]; signals: number[]; trades: VTrade[];
}

type Key = 'virtual' | 'signals' | 'stats' | 'balance' | 'portfolio' | 'strategies' | 'control';
const cache: Partial<Record<Key, unknown>> = {};
const subs = new Set<() => void>();
const inflight: Partial<Record<Key, Promise<boolean>>> = {};
const URL: Record<Key, string> = { signals: './api/signals', stats: './api/stats', balance: './api/balance', portfolio: './api/portfolio', strategies: './api/strategies', control: './api/control', virtual: './api/virtual' };

/** Shu ochilishda kerak bo'lgan bo'limlar. Qulf paytida 423 olgani keshda yo'q, lekin ochilgach baribir so'ralishi kerak. */
const wanted = new Set<Key>(['signals', 'stats']);

let era = 0; // hisob almashganda yo'ldagi eski javoblar tashlab yuboriladi

/** Hisob almashdi yoki chiqildi: shaxsiy ma'lumot xotirada va ekranda qolmaydi. */
export function clearPrivate() {
  era += 1;
  const had = (['balance', 'portfolio', 'stats', 'signals', 'control', 'virtual'] as Key[]).filter((k) => cache[k] !== undefined || inflight[k]);
  for (const k of had) { delete cache[k]; delete inflight[k]; }
  subs.forEach((f) => f());
  for (const k of had) void load(k);
}

/** true — server javob berdi; false — aloqa yo'q yoki server xatosi. */
export function load(k: Key): Promise<boolean> {
  wanted.add(k);
  const mine = era;
  const p: Promise<boolean> = (inflight[k] ??= fetch(URL[k], { credentials: 'include', headers: { accept: 'application/json' } })
    .then(async (r) => {
      const j = await r.json().catch(() => null);
      if (mine !== era || r.status === 423 || r.status === 401) return true;   // qulf va «kirilmagan» javobi keshga yozilmasin
      if (k === 'portfolio' && !r.ok) window.setTimeout(() => void load('portfolio'), 65_000);
      if (j && !r.redirected && (r.ok || k === 'balance' || (k === 'portfolio' && !cache.portfolio))) {
        cache[k] = j;
        subs.forEach((f) => f());
      }
      return r.status < 500;
    })
    .catch(() => false)
    .finally(() => { if (mine === era) delete inflight[k]; }));
  return p;
}

/** Hammasini qayta so'raydi. Natija — signallar serverdan keldimi (birja sekin javob bersa 6 soniyadan ortiq kutilmaydi). */
export function reloadAll(): Promise<boolean> {
  const main = load('signals');
  const all = [...wanted].map(load);
  return Promise.race([Promise.all(all), new Promise((r) => window.setTimeout(r, 6000))]).then(() => Promise.race([main, Promise.resolve(false)]));
}

/** Server amal javobida qaytargan yangi holat: qayta so'rov kutilmaydi. */
export function put(k: Key, v: unknown) {
  cache[k] = v;
  subs.forEach((f) => f());
}

/** Yangilab, natijasini qaytaradi (ovozli yordamchi kartalari uchun). Kirilmagan bo'lsa — undefined. */
export const fresh = async <T>(k: Key): Promise<T | undefined> => { await load(k); return cache[k] as T | undefined; };

/** Keshni kuzatadi, o'zi so'rov yubormaydi (ro'yxatdagi ko'p kartalar uchun). */
function usePeek<T>(k: Key): T | undefined {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return cache[k] as T | undefined;
}

function useKey<T>(k: Key, every: number): T | undefined {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    if (cache[k] === undefined) void load(k);
    const t = window.setInterval(() => !document.hidden && void load(k), every);
    return () => {
      subs.delete(f);
      clearInterval(t);
    };
  }, [k, every]);
  return cache[k] as T | undefined;
}

export const useSignals = () => useKey<{ signals: Sig[]; premium: boolean }>('signals', 20_000);
export const useStats = () => useKey<Stats>('stats', 60_000);
export const useBalance = () => useKey<Balance>('balance', 20_000);
export const usePortfolio = () => useKey<Portfolio>('portfolio', 300_000);
export const useControl = () => useKey<Control>('control', 30_000);
export const useVirtual = () => useKey<Virtual>('virtual', 20_000);
export const useVirtualPeek = () => usePeek<Virtual>('virtual');
export const useStrategies = () => useKey<Strategies>('strategies', 120_000);

if (typeof window !== 'undefined') {
  window.addEventListener('apex:sync', () => void reloadAll());
  window.addEventListener('apex:premium', () => void reloadAll());
}

export const fmtPx = (v?: number | null) =>
  v == null ? '—' : v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ') : v >= 1 ? String(+v.toPrecision(6)) : String(+v.toPrecision(4));
export const sign = (v: number, d = 1) => `${v > 0 ? '+' : ''}${v.toFixed(d)}`;
export const ago = (ms: number) => {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'hozirgina';
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  return `${Math.floor(s / 86400)} kun oldin`;
};
