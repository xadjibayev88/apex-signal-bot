// Nazorat markazi: /api/control turlari va hisob-kitoblari. Raqamlar serverdan (Binance hisobidan) keladi.
import { accountApi } from '../state/account';

export interface Pos {
  symbol: string; side: 'LONG' | 'SHORT'; amt: number; entry: number; mark: number; pnl: number; roe: number | null; lev: number; size: number;
  margin: number; cross: boolean; liq: number | null; liqPct: number | null; left: number | null; near: boolean; hedge: boolean;
  /** known=false — TP/SL ro'yxati o'qilmadi (stop yo'q degani emas). */
  known: boolean; stop: number | null; takes: number[]; funding: number | null; nextFunding: number | null;
}
export type EvKind = 'open' | 'skip' | 'close' | 'tp' | 'error' | 'pause' | 'resume' | 'stop' | 'order';
export interface Ev { id: number; kind: EvKind; symbol: string; text: string; at: number }
export interface Control {
  ok: boolean; connected: boolean; live: boolean; manual: boolean; feePct: number; maxLeverage: number; telegram: boolean; error?: string;
  notify: { copy: boolean; liq: boolean };
  journal: Ev[];
  bot: { active: boolean; configured: boolean; open: number; maxPositions: number; dailyLossPct: number; maxExposure: number } | null;
  account?: {
    wallet: number; available: number; upnl: number; equity: number; testnet: boolean; dayNet: number | null; positions: Pos[];
    risk: { lossPct: number | null; limitPct: number | null; lev: number; marginPct: number; near: string[]; noStop: string[] };
  };
}
export interface KeyInfo {
  ok: boolean; hint: string; testnet: boolean; added: number | null; error?: string; hedge?: boolean;
  futures?: boolean; withdraw?: boolean; transfer?: boolean; ip?: boolean; expires?: number | null;
}

export const coin = (symbol: string) => symbol.replace(/USDT$/, '');

/** Narx yo'li: likvidatsiya, stop, kirish, hozirgi narx va TP bitta chiziqda (0..1, chapda — xavf tomoni). */
export function track(p: Pos): { k: 'liq' | 'stop' | 'entry' | 'tp' | 'mark'; v: number; x: number }[] {
  const tp = p.takes.length ? p.takes[p.takes.length - 1] : null;
  const pts = ([['liq', p.liq], ['stop', p.stop], ['entry', p.entry], ['tp', tp], ['mark', p.mark]] as const).filter((q): q is [typeof q[0], number] => q[1] != null && q[1] > 0);
  const vs = pts.map(([, v]) => v);
  const lo = Math.min(...vs), hi = Math.max(...vs);
  if (!(hi > lo)) return pts.map(([k, v]) => ({ k, v, x: 0.5 }));
  return pts.map(([k, v]) => { const x = (v - lo) / (hi - lo); return { k, v, x: p.side === 'LONG' ? x : 1 - x }; });
}

/** Stop shu narxda urilsa natija (USDT, komissiyasiz). */
export const atPrice = (p: Pos, price: number) => (price - p.entry) * p.amt * (p.side === 'LONG' ? 1 : -1);

/** TP/SL narxini yuborishdan oldingi tekshiruv — server ham xuddi shuni tekshiradi. */
export function levelError(p: Pos, stop: number | null, take: number | null): string {
  const long = p.side === 'LONG';
  if (stop == null && take == null) return '';
  if (stop != null && !(stop > 0)) return "Stop narxi noto'g'ri";
  if (take != null && !(take > 0)) return "Take Profit narxi noto'g'ri";
  if (stop != null && (long ? stop >= p.mark : stop <= p.mark)) return `Stop hozirgi narxdan ${long ? 'past' : 'yuqori'} bo'lsin`;
  if (stop != null && p.liq && (long ? stop <= p.liq : stop >= p.liq)) return 'Stop likvidatsiya narxidan keyin turibdi, u ishlamaydi';
  if (take != null && (long ? take <= p.mark : take >= p.mark)) return `Take Profit hozirgi narxdan ${long ? 'yuqori' : 'past'} bo'lsin`;
  return '';
}

export const left = (ms: number, now = Date.now()) => {
  const m = Math.max(0, Math.round((ms - now) / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)} soat ${m % 60} daqiqa` : `${m} daqiqa`;
};

export interface ActRes { ok?: boolean; message?: string; paused?: boolean; closed?: string[] }
/** Buyruq yuborish: har urinish yangi bir martalik raqam bilan (ikki marta bosish ikkita buyurtma bo'lmaydi). */
export const act = (path: 'open' | 'close' | 'tpsl' | 'stop', body: Record<string, unknown>, rid: string) =>
  accountApi<ActRes>(`control/${path}`, { method: 'POST', body: JSON.stringify({ ...body, rid }) });
export const newRid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** Telegram ichidamizmi: u yerda fayl yuklab olish ishlamaydi, CSV bot orqali boradi. */
export const inTelegram = () => !!(window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData;
