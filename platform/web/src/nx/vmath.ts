// Virtual savdo hisob-kitobi (sof funksiyalar): oynadagi raqamlar server qoidasi bilan bir xil (app/virtual.py).
import type { Sig, Virtual } from '../state/data';

export const levOf = (g: Pick<Sig, 'leverage'>, v: Pick<Virtual, 'maxLeverage'>) => Math.max(1, Math.min(g.leverage, v.maxLeverage));

/** Komissiyaga joy qoldirib, sarflash mumkin bo'lgan eng katta summa. */
export function maxAmount(free: number, lev: number, feePct: number): number {
  return Math.max(0, Math.floor(((free - 0.005) / (1 + (lev * feePct) / 100)) * 100) / 100);
}

/** Stop urilsa taxminiy zarar: narx farqi va ikki tomonlama komissiya. */
export function stopLoss(amount: number, lev: number, price: number, stop: number, feePct: number): number {
  const size = amount * lev;
  return (Math.abs(price - stop) / price) * size + ((size * feePct) / 100) * (1 + stop / price);
}

/** Bu signalga kirish kechmi (bo'lsa — sababi). */
export function late(g: Pick<Sig, 'tp' | 'status' | 'price' | 'stop' | 'targets' | 'side'>): string | null {
  if (g.tp > 0 || g.status !== 'open') return 'Signal birinchi targetga yetgan, endi kirish kech';
  if (g.price != null && g.stop != null && g.targets?.length) {
    const long = g.side === 'LONG', t1 = g.targets[0];
    if (long ? g.price >= t1 || g.price <= g.stop : g.price <= t1 || g.price >= g.stop) return "Narx kirish oralig'idan chiqib ketgan";
  }
  return null;
}

/** Signalni virtual hisobda nega ochib bo'lmaydi (bo'lsa — null). */
export function blocked(g: Pick<Sig, 'tp' | 'status' | 'price' | 'stop' | 'targets' | 'side'>, v: Pick<Virtual, 'free' | 'minMargin' | 'maxOpen' | 'trades'>): string | null {
  const why = late(g);
  if (why) return why;
  if (v.trades.filter((t) => t.open).length >= v.maxOpen) return `Bir vaqtda ko'pi bilan ${v.maxOpen} ta virtual savdo ochiladi`;
  if (v.free < v.minMargin) return "Bo'sh virtual mablag' yetarli emas";
  return null;
}
