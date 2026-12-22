// Nusxa sozlamalari: turi, boshlang'ich qiymat va taxminiy hisob (sof funksiyalar). Yakuniy tekshiruv — serverda (copyset.py).
import type { StratId } from '../state/data';
import type { ArtKind } from './Art3D';

/** Ikkita haqiqiy signal manbasining nomi va tasviri. */
export const STRAT: Record<StratId, { name: string; line: string; art: ArtKind }> = {
  manual: { name: 'Muallif signallari', line: "ApexTrader jamoasi bozorni o'zi tahlil qilib, qo'lda e'lon qiladi.", art: 'gem' },
  auto: { name: '15M avto-signal', line: 'Bot trend va impulsni 15 daqiqalik grafikda kuzatib, shartlar mos kelsa signal beradi.', art: 'candles' },
};

export type CopySet = {
  mode: 'pct' | 'fixed'; sizePct: number; fixedUsdt: number; leverage: number; margin: 'ISOLATED' | 'CROSSED';
  maxPositions: number; dailyLossPct: number; maxExposure: number; slipPct: number; breakeven: boolean; sources: StratId[];
  symbolMode: 'all' | 'only' | 'except'; symbols: string[];
};
export type Bot = { active: boolean; sizePct: number; leverage: number; maxPositions: number; open: number; configured?: boolean; maxLeverage?: number; copy?: CopySet };

const BASE: CopySet = { mode: 'pct', sizePct: 5, fixedUsdt: 20, leverage: 5, margin: 'ISOLATED', maxPositions: 3, dailyLossPct: 10, maxExposure: 0, slipPct: 0, breakeven: true, sources: ['manual', 'auto'], symbolMode: 'all', symbols: [] };
export const fromBot = (b: Bot | null | undefined): CopySet => ({ ...BASE, ...(b?.copy ?? {}) });
export const payload = (c: CopySet): CopySet => ({
  mode: c.mode, sizePct: c.sizePct, fixedUsdt: c.fixedUsdt, leverage: c.leverage, margin: c.margin, maxPositions: c.maxPositions, dailyLossPct: c.dailyLossPct,
  maxExposure: c.maxExposure, slipPct: c.slipPct, breakeven: c.breakeven, sources: c.sources, symbolMode: c.symbolMode, symbols: c.symbols,
});

/** Bitta savdoga bo'sh balansning eng ko'p ulushi (server ham shu chegarani qo'llaydi). */
export const MAX_PCT = 25;

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Bitta savdo: marja, pozitsiya hajmi va stop urilsa taxminiy zarar. balance — bo'sh mablag'; stopPct — kirishdan stopgacha %. */
export function estimate(c: CopySet, balance: number | null | undefined, stopPct: number | null | undefined) {
  if (!balance || balance <= 0) return null;
  const margin = c.mode === 'fixed' ? c.fixedUsdt : (balance * c.sizePct) / 100;
  const notional = margin * c.leverage;
  const loss = stopPct ? r2((notional * stopPct) / 100) : null;
  const lossPct = loss == null ? null : r2((loss / balance) * 100);
  return { margin: r2(margin), notional: r2(notional), loss, lossPct, allPct: lossPct == null ? null : r2(lossPct * c.maxPositions), over: margin > (balance * MAX_PCT) / 100 };
}
