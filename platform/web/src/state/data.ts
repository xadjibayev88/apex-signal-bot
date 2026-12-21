// Signallar, natijalar va balans: serverdan olinadi, xotirada keshlanadi (sahifalar orasida qayta yuklanmaydi).
import { useEffect, useState } from 'react';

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
  positions?: { symbol: string; side: string; amt: number; entry: number; mark: number; pnl: number; lev: number }[];
}

type Key = 'signals' | 'stats' | 'balance';
const cache: Partial<Record<Key, unknown>> = {};
const subs = new Set<() => void>();
const inflight: Partial<Record<Key, Promise<void>>> = {};
const URL: Record<Key, string> = { signals: './api/signals', stats: './api/stats', balance: './api/balance' };

export function load(k: Key): Promise<void> {
  inflight[k] ??= fetch(URL[k], { credentials: 'include', headers: { accept: 'application/json' } })
    .then(async (r) => {
      const j = await r.json().catch(() => null);
      if (j && (r.ok || k === 'balance')) {
        cache[k] = j;
        subs.forEach((f) => f());
      }
    })
    .catch(() => undefined)
    .finally(() => delete inflight[k]);
  return inflight[k]!;
}

export function reloadAll() {
  void load('signals');
  void load('stats');
  if (cache.balance) void load('balance');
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

if (typeof window !== 'undefined') {
  window.addEventListener('apex:sync', reloadAll);
  window.addEventListener('apex:premium', reloadAll);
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
