// Ovozli AI vositalari: Gemini nimani ko'rsatishni so'raydi, ilova esa haqiqiy raqamni oladi, ekranda karta ochadi va shu raqamlarni
// AI'ga qaytaradi. AI hech qachon raqamni o'zi to'qimaydi. Nomlari va parametrlari serverda e'lon qilingan (app/voice.py TOOLS).
// Narx tarixi, umumiy bozor va yangiliklar bitta so'rov bilan serverdan keladi (app/know.py): yozma AI ham o'shandan foydalanadi.
import { spoken } from './spoken';
import { fresh, type Balance, type Period, type Sig, type Stats, type Virtual } from '../state/data';

export type Page = 'signals' | 'market' | 'wallet' | 'stats' | 'profile' | 'chat';
const PAGES: readonly Page[] = ['signals', 'market', 'wallet', 'stats', 'profile', 'chat'];
/** Signallar natijasi davri va bozor tarixi davri. */
export type Span = 'day' | 'week' | 'month' | 'all';
export type Era = 'day' | 'week' | 'month' | 'quarter' | 'half' | 'year' | 'all';

/** `at` — aniq sana so'ralgan: o'sha paytdagi narx, `change` esa o'shandan hozirgacha. */
export interface PriceInfo { sym: string; name: string; img?: string | null; price: number; change: number | null; span: Era; high: number; low: number; line: number[]; at: { t: number; unit: 'minute' | 'day' | 'month' | 'year'; p: number } | null }
export interface MarketCoin { id: string; sym: string; img?: string | null; ch: number }
export interface MarketInfo { span: Era; up: number; down: number; top: MarketCoin[]; low: MarketCoin[]; cap: number | null; ch: number | null; mood: number | null }
export interface NewsItem { title: string; url: string; source: string; at: number }

export type CardData =
  | ({ kind: 'price' } & PriceInfo)
  | ({ kind: 'market' } & MarketInfo)
  | { kind: 'news'; list: NewsItem[] }
  | { kind: 'signals'; coin?: string; list: Sig[]; total: number }
  | { kind: 'account'; bal?: Balance; virt?: Virtual }
  | { kind: 'results'; span: Span; p: Period }
  | { kind: 'page'; page: Page };
export type Kind = CardData['kind'];
/** `say` — AI'ga qaytadigan raqamlar, `data` — ekrandagi karta. `data` bo'lmasa karta xatoni ko'rsatadi. */
export interface Result { data?: CardData; say: Record<string, unknown> }

/** Vosita nomi → karta turi: karta natija kelmasdan oldin ochiladi. */
export const KIND: Record<string, Kind> = { price: 'price', market: 'market', news: 'news', signals: 'signals', account: 'account', results: 'results', open_page: 'page' };

const NAMES: Record<string, string> = {
  BITCOIN: 'BTC', BITKOIN: 'BTC', ETHEREUM: 'ETH', EFIRIUM: 'ETH', EFIR: 'ETH', SOLANA: 'SOL', RIPPLE: 'XRP', DOGECOIN: 'DOGE', TONCOIN: 'TON', BINANCECOIN: 'BNB', CARDANO: 'ADA', LITECOIN: 'LTC', TRON: 'TRX', AVALANCHE: 'AVAX', CHAINLINK: 'LINK', POLKADOT: 'DOT',
};
export function symOf(v: unknown): string {
  const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(?<=.)(USDT|USD|PERP)$/, '').slice(0, 15);
  return NAMES[s] ?? s;
}
const round = (v: number, d = 2) => Number(v.toFixed(d));

type Known = { card?: unknown; say?: Record<string, unknown> };
/** Bozor xotirasi: /api/know/price, market, news. Sana va soat foydalanuvchining vaqti bilan so'raladi. */
async function know(name: string, a: Record<string, unknown>): Promise<Known & { say: Record<string, unknown> }> {
  const q = new URLSearchParams({ tz: String(-new Date().getTimezoneOffset()) });
  for (const [k, v] of Object.entries(a)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v).slice(0, 40));
  const r = await fetch(`./api/know/${name}?${q}`, { credentials: 'include', headers: { accept: 'application/json' } });
  const b = (await r.json().catch(() => null)) as Known | null;
  return b?.say ? { card: b.card, say: b.say } : { say: { error: 'the data could not be loaded' } };
}

export const RUN: Record<string, (a: Record<string, unknown>) => Promise<Result>> = {
  price: async (a) => {
    const coin = symOf(a.coin);
    if (!coin) return { say: { error: 'coin not given' } };
    const { card, say } = await know('price', { coin, period: a.period, date: a.date, at: a.time });
    return { say, data: card ? { kind: 'price', ...(card as PriceInfo) } : undefined };
  },

  market: async (a) => {
    const { card, say } = await know('market', { period: a.period });
    return { say, data: card ? { kind: 'market', ...(card as MarketInfo) } : undefined };
  },

  news: async (a) => {
    const { card, say } = await know('news', { coin: symOf(a.coin) });
    return { say, data: card ? { kind: 'news', list: (card as { list: NewsItem[] }).list } : undefined };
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
        list: list.slice(0, 6).map((g) => (g.locked ? { coin: g.base, side: g.side, locked: true } : { coin: g.base, side: g.side, leverage: g.leverage, entry_usd: g.entry, stop_usd: g.stop, targets_usd: g.targets, targets_hit: g.tp, price_now_usd: g.price, result_on_margin_percent: g.pnl == null ? null : round(g.pnl, 1) })),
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

  open_page: async (a) => {
    const page = PAGES.find((p) => p === a.page);
    return page ? { data: { kind: 'page', page }, say: { opened: page } } : { say: { error: 'no such page' } };
  },
};

const LIMIT_MS = 6000;
/** Vositani bajaradi. Javob kechiksa yoki xato bo'lsa ham AI kutib qolmaydi: nima bo'lganini biladi. */
export async function runTool(name: string, { lang, ...args }: Record<string, unknown>): Promise<Result> {
  const f = RUN[name];
  if (!f) return { say: { error: 'unknown tool' } };
  const late = new Promise<Result>((ok) => { window.setTimeout(() => ok({ say: { error: 'the data did not arrive in time' } }), LIMIT_MS); });
  const r = await Promise.race([f(args).catch((): Result => ({ say: { error: 'the data could not be read' } })), late]);
  return { ...r, say: spoken(r.say, lang === 'uz') as Result['say'] }; // raqamlar suhbat tilida aytishga tayyor
}
