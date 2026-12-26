// Ovozli AI vositalari: Gemini nimani ko'rsatishni so'raydi, ilova esa haqiqiy raqamni oladi, ekranda karta ochadi va shu raqamlarni
// AI'ga qaytaradi. AI hech qachon raqamni o'zi to'qimaydi. Nomlari va parametrlari serverda e'lon qilingan (app/voice.py TOOLS).
import { fmtUsd, type Coin } from '../screens/Market';
import { calc, type CalcOut } from '../screens/SignalTools';
import { fresh, type Balance, type Period, type Sig, type Stats, type Virtual } from '../state/data';

export type Page = 'signals' | 'market' | 'wallet' | 'stats' | 'profile' | 'calc' | 'chat';
const PAGES: readonly Page[] = ['signals', 'market', 'wallet', 'stats', 'profile', 'calc', 'chat'];
export type Span = 'day' | 'week' | 'month' | 'all';

export type CardData =
  | { kind: 'price'; sym: string; name: string; img?: string; price: number; ch24: number | null; high?: number; low?: number; line: number[] }
  | { kind: 'signals'; coin?: string; list: Sig[]; total: number }
  | { kind: 'account'; bal?: Balance; virt?: Virtual }
  | { kind: 'results'; span: Span; p: Period }
  | { kind: 'market'; up: number; down: number; top: Coin[]; low: Coin[] }
  | { kind: 'risk'; balance: number; riskPct: number; entry: number; stop: number; out: CalcOut }
  | { kind: 'page'; page: Page };
export type Kind = CardData['kind'];
/** `say` — AI'ga qaytadigan raqamlar, `data` — ekrandagi karta. `data` bo'lmasa karta xatoni ko'rsatadi. */
export interface Result { data?: CardData; say: Record<string, unknown> }

/** Vosita nomi → karta turi: karta natija kelmasdan oldin ochiladi. */
export const KIND: Record<string, Kind> = { price: 'price', signals: 'signals', account: 'account', results: 'results', market: 'market', risk: 'risk', open_page: 'page' };

const NAMES: Record<string, string> = {
  BITCOIN: 'BTC', BITKOIN: 'BTC', ETHEREUM: 'ETH', EFIRIUM: 'ETH', EFIR: 'ETH', SOLANA: 'SOL', RIPPLE: 'XRP', DOGECOIN: 'DOGE', TONCOIN: 'TON', BINANCECOIN: 'BNB', CARDANO: 'ADA', LITECOIN: 'LTC', TRON: 'TRX', AVALANCHE: 'AVAX', CHAINLINK: 'LINK', POLKADOT: 'DOT',
};
export function symOf(v: unknown): string {
  const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(?<=.)(USDT|USD|PERP)$/, '').slice(0, 15);
  return NAMES[s] ?? s;
}
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[\s,]/g, '')));
const round = (v: number, d = 2) => Number(v.toFixed(d));

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { credentials: 'include', headers: { accept: 'application/json' } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}
const coins = async () => (await json<{ coins?: Coin[] }>('./api/market'))?.coins ?? [];

export const RUN: Record<string, (a: Record<string, unknown>) => Promise<Result>> = {
  price: async (a) => {
    const sym = symOf(a.coin);
    if (!sym) return { say: { error: 'coin not given' } };
    const [list, line, live] = await Promise.all([coins(), json<{ c?: number[]; h?: number; l?: number }>(`./api/spark/${sym}USDT`), json<{ price?: number }>(`./api/price/${sym}USDT`)]);
    const c = list.find((x) => x.sym.toUpperCase() === sym);
    const price = Number(live?.price) || c?.price || 0;
    if (!(price > 0)) return { say: { error: 'this coin was not found' } };
    const pts = line?.c?.length ? line.c : (c?.spark ?? []);
    const ch24 = c?.ch24 ?? (line?.c?.length ? (price / line.c[0] - 1) * 100 : null);
    const high = line?.h || c?.high, low = line?.l || c?.low;
    return {
      data: { kind: 'price', sym, name: c?.name ?? sym, img: c?.img || undefined, price, ch24, high, low, line: pts },
      say: { coin: c?.name ?? sym, price_usd: price, change_24h_percent: ch24 === null ? null : round(ch24), high_24h: high, low_24h: low, change_7d_percent: c?.ch7 == null ? null : round(c.ch7) },
    };
  },

  signals: async (a) => {
    const coin = symOf(a.coin) || undefined;
    const all = (await fresh<{ signals: Sig[] }>('signals'))?.signals;
    if (!all) return { say: { error: 'signals could not be loaded' } };
    const open = all.filter((g) => !g.closed), list = coin ? open.filter((g) => g.base.toUpperCase() === coin) : open;
    return {
      data: { kind: 'signals', coin, list: list.slice(0, 3), total: list.length },
      say: {
        open_signals: list.length, ...(coin && !list.length ? { note: `no open signal for ${coin}`, other_open_signals: open.length } : {}),
        list: list.slice(0, 6).map((g) => (g.locked ? { coin: g.base, side: g.side, locked: true } : { coin: g.base, side: g.side, leverage: g.leverage, entry: g.entry, stop: g.stop, targets: g.targets, targets_hit: g.tp, price_now: g.price, result_on_margin_percent: g.pnl == null ? null : round(g.pnl, 1) })),
      },
    };
  },

  account: async () => {
    const [bal, virt] = await Promise.all([fresh<Balance>('balance'), fresh<Virtual>('virtual')]);
    if (!bal && !virt) return { say: { error: 'the user is not signed in; offer to sign in from the Profile page' } };
    return {
      data: { kind: 'account', bal, virt },
      say: {
        binance: bal?.connected ? (bal.ok ? { equity_usdt: bal.equity, available_usdt: bal.available, open_result_usdt: bal.upnl, positions: bal.positions?.slice(0, 6).map((p) => ({ coin: p.symbol, side: p.side, result_usdt: round(p.pnl), leverage: p.lev })) } : { error: bal.error }) : 'not connected',
        virtual_account: virt ? { equity_usdt: round(virt.equity), started_with_usdt: virt.start, wins: virt.w, losses: virt.l, open_trades: virt.trades.filter((t) => t.open).length } : null,
      },
    };
  },

  results: async (a) => {
    const span = (['day', 'week', 'month', 'all'] as const).find((k) => k === a.period) ?? 'week';
    const p = (await fresh<Stats>('stats'))?.periods?.[span];
    if (!p) return { say: { error: 'results could not be loaded' } };
    return {
      data: { kind: 'results', span, p },
      say: { period: span, signals: p.n, wins: p.w, losses: p.l, win_rate_percent: p.wr, sum_of_results_on_margin_percent: p.sum, best_percent: p.best, worst_percent: p.worst, note: 'past results do not guarantee future results' },
    };
  },

  market: async () => {
    const list = (await coins()).filter((c) => c.ch24 != null);
    if (!list.length) return { say: { error: 'market data could not be loaded' } };
    const by = [...list].sort((x, y) => (y.ch24 ?? 0) - (x.ch24 ?? 0)), up = list.filter((c) => (c.ch24 ?? 0) >= 0).length;
    const brief = (c: Coin) => ({ coin: c.name, symbol: c.sym.toUpperCase(), change_24h_percent: round(c.ch24 ?? 0) });
    const top = by.slice(0, 3), low = by.slice(-3).reverse();
    return {
      data: { kind: 'market', up, down: list.length - up, top, low },
      say: { coins_up: up, coins_down: list.length - up, leaders: top.map(brief), losers: low.map(brief), bitcoin: list.filter((c) => c.sym === 'btc').map((c) => ({ price_usd: c.price, ...brief(c) }))[0] },
    };
  },

  risk: async (a) => {
    const i = { balance: num(a.balance), riskPct: num(a.risk_percent), entry: num(a.entry), stop: num(a.stop) };
    const out = calc({ ...i, maxLev: num(a.leverage) || 20 });
    if (!out) return { say: { error: 'balance, risk percent, entry and stop price are needed, and entry must differ from stop' } };
    return {
      data: { kind: 'risk', ...i, out },
      say: { side: out.side, position_size_usdt: round(out.notional), leverage: out.leverage, margin_usdt: round(out.margin), loss_at_stop_usdt: round(out.riskUsd), stop_distance_percent: round(out.stopPct), first_target: out.tps[0] && { price: out.tps[0].price, profit_usdt: round(out.tps[0].profit) } },
    };
  },

  open_page: async (a) => {
    const page = PAGES.find((p) => p === a.page);
    return page ? { data: { kind: 'page', page }, say: { opened: page } } : { say: { error: 'no such page' } };
  },
};

const LIMIT_MS = 7000;
/** Vositani bajaradi. Javob kechiksa yoki xato bo'lsa ham AI kutib qolmaydi: nima bo'lganini biladi. */
export async function runTool(name: string, args: Record<string, unknown>): Promise<Result> {
  const f = RUN[name];
  if (!f) return { say: { error: 'unknown tool' } };
  const late = new Promise<Result>((ok) => { window.setTimeout(() => ok({ say: { error: 'the data did not arrive in time' } }), LIMIT_MS); });
  return Promise.race([f(args).catch((): Result => ({ say: { error: 'the data could not be read' } })), late]);
}

export { fmtUsd };
