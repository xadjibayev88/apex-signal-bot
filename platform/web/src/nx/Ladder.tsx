// Narx zinapoyasi: yuqorida eng uzoq TP, pastda SL, hozirgi (yoki yopilgan) narx o'z o'rnida. O'ngdagi foiz — yelka bilan, ya'ni
// haqiqatda qo'lga tegadigan foyda yoki zarar, Natijalar va Binance'dagidek. Narxning o'zi necha foiz yurgani ko'rsatilmaydi
// (egasi 2026-12-26).
import type { ReactNode } from 'react';
import { Ic } from '../components/Icons';
import { RollNum } from '../components/fx60/RollNumber';
import { T } from '../i18n/T';
import { fmtPx, type Sig } from '../state/data';
import { moveOf, roi } from './ladder';

/** Yopilgan signal: qayerda va nima uchun tugagani, har maqsadda qancha qismi yopilgani (/api/signals/{id}). */
export interface Ending { how: 'tp' | 'be' | 'stop' | 'liq' | 'manual'; exit: number; split: number[] }
type Step = { key: string; label: ReactNode; px: number; kind: 'tp' | 'en' | 'sl' | 'now'; hit?: boolean; note?: ReactNode; end?: boolean };

export function Ladder({ g, end }: { g: Sig; end?: Ending }) {
  const long = g.side === 'LONG', entry = g.entry!, stop = g.stop!, targets = g.targets!;
  const left = end ? Math.max(0, 100 - end.split.slice(0, g.tp).reduce((a, b) => a + b, 0)) : 0;
  const rest = left === 100 ? "to'liq yopildi" : `qolgan ${left}% yopildi`;
  const steps: Step[] = [
    ...targets.map((t, i) => ({ key: `tp${i}`, label: `TP${i + 1}`, px: t, kind: 'tp' as const, hit: i < g.tp, note: end && i < g.tp ? `${end.split[i]}% yopildi` : undefined, end: end?.how === 'tp' && i === targets.length - 1 })),
    { key: 'en', label: <T s="Kirish|narx" />, px: entry, kind: 'en', end: end?.how === 'be', note: end?.how === 'be' ? rest : undefined },
    { key: 'sl', label: 'SL', px: stop, kind: 'sl', end: end?.how === 'stop', note: end?.how === 'stop' ? rest : undefined },
  ];
  if (!g.closed && g.price != null) steps.push({ key: 'now', label: 'Hozir', px: g.price, kind: 'now' });
  if (end && (end.how === 'manual' || end.how === 'liq')) steps.push({ key: 'now', label: 'Yopildi', px: end.exit, kind: 'now', note: rest });
  const up = (v: number) => (long ? v - entry : entry - v);
  steps.sort((a, b) => up(b.px) - up(a.px) || (a.kind === 'now' ? -1 : 1));
  return (
    <ol className="nx-lad" aria-label="Narx darajalari">
      <li className="nx-lad-h" aria-hidden="true"><span>Daraja</span><span>Narx</span><span>{`${g.leverage}x bilan`}</span></li>
      {steps.map((s) => {
        const m = s.kind === 'en' ? null : moveOf(s.px, entry, long);
        // «Hozir» qatori karta tepasidagi natija bilan bir xil bo'lsin: u olingan TP'larni ham hisobga oladi
        const gain = m == null ? null : s.key === 'now' && !g.closed && g.pnl != null ? g.pnl : m * g.leverage;
        return (
          <li key={s.key} className={`nx-lad-r ${s.kind} ${s.hit ? 'hit' : ''} ${s.end ? 'end' : ''}`}>
            <span className="nx-lad-l"><i aria-hidden="true">{s.hit ? <Ic name="check" size={11} /> : null}</i><span>{s.label}{s.note && <small>{s.note}</small>}</span></span>
            <b>{s.key === 'now' && !g.closed ? <RollNum text={fmtPx(s.px)} /> : fmtPx(s.px)}</b>
            <em className={gain == null ? '' : gain >= 0 ? 'pos' : 'neg'}>{gain == null ? '—' : roi(gain)}</em>
          </li>
        );
      })}
    </ol>
  );
}
