// Risk kalkulyatori: stopda yo'qotishga rozi bo'lingan summa bo'yicha pozitsiya hajmi, yelka, marja va maqsadlardagi foyda.
// Ovozli AI ham shu hisobni ishlatadi (voice/tools.ts). Ko'rinishi: ui/wizard.css `.cl-*`.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { RollNum } from '../components/fx60/RollNumber';
import { Art3D } from '../nx/Art3D';
import { fmtPx } from '../state/data';

const num = (s: string) => {
  const v = parseFloat(s.replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(v) ? v : NaN;
};

function Field({ label, value, set, ph, suffix }: { label: string; value: string; set: (v: string) => void; ph?: string; suffix?: string }) {
  return (
    <label className="bn-field">
      <span>{label}</span>
      <span className="bn-row">
        <input value={value} onChange={(e) => set(e.target.value)} placeholder={ph} inputMode="decimal" autoComplete="off" spellCheck={false} />
        {suffix && <em className="tool-suffix">{suffix}</em>}
      </span>
    </label>
  );
}

export const SAFE_LOSS = 0.5; // stopda marjaning ko'pi bilan 50% i (bot bilan bir xil qoida)

export interface CalcIn { balance: number; riskPct: number; entry: number; stop: number; maxLev: number; targets?: number[] }
export interface CalcOut {
  side: 'LONG' | 'SHORT'; stopPct: number; riskUsd: number; notional: number; qty: number; leverage: number; margin: number;
  liq: number; capped: boolean; tps: { price: number; r: number; profit: number }[];
}

/** Xavf asosidagi hajm: stopda balansning riskPct % i yo'qoladi; yelka — stopda marjaning SAFE_LOSS qismidan ko'pi ketmaydigan eng kattasi. */
export function calc(i: CalcIn): CalcOut | null {
  const { balance, riskPct, entry, stop, maxLev } = i;
  if (!(balance > 0 && riskPct > 0 && entry > 0 && stop > 0) || entry === stop) return null;
  const side = stop < entry ? 'LONG' : 'SHORT';
  const frac = Math.abs(entry - stop) / entry;
  const leverage = Math.max(1, Math.min(Math.max(1, Math.floor(maxLev)), Math.floor(SAFE_LOSS / frac)));
  let riskUsd = (balance * riskPct) / 100;
  let notional = riskUsd / frac;
  let margin = notional / leverage;
  const capped = margin > balance;
  if (capped) {
    margin = balance;
    notional = margin * leverage;
    riskUsd = notional * frac;
  }
  const sgn = side === 'LONG' ? 1 : -1;
  const tgts = i.targets?.length ? i.targets : [1, 2, 3].map((k) => entry + sgn * k * Math.abs(entry - stop));
  const tps = tgts.filter((t) => (t - entry) * sgn > 0).map((t) => ({ price: t, r: Math.abs(t - entry) / Math.abs(entry - stop), profit: (notional * Math.abs(t - entry)) / entry }));
  return { side, stopPct: frac * 100, riskUsd, notional, qty: notional / entry, leverage, margin, liq: entry * (1 - sgn / leverage), capped, tps };
}

const usd = (v: number) => `$${v >= 1000 ? Math.round(v).toLocaleString('en-US').replace(/,/g, ' ') : v.toFixed(2)}`;
const KEY = 'apex.calc.v1';
const LEVS = ['5', '10', '20', '50'];
function saved(): { b?: string; r?: string } {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') as { b?: string; r?: string }; } catch { return {}; }
}
const Row = ({ label, sub, children, cls = '' }: { label: ReactNode; sub?: string; children: ReactNode; cls?: string }) => (
  <li><span>{label}{sub && <small data-no-i18n="">{sub}</small>}</span><b className={cls} data-no-i18n="">{children}</b></li>
);

export function CalcSheet({ onClose }: { onClose: () => void }) {
  const [was] = useState(saved);
  const [bal, setBal] = useState(was.b ?? '100'), [risk, setRisk] = useState(was.r ?? '2');
  const [entry, setEntry] = useState(''), [stop, setStop] = useState(''), [lev, setLev] = useState('20');
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ b: bal, r: risk })); } catch { /* xotira yopiq */ } }, [bal, risk]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const out = useMemo(() => calc({ balance: num(bal), riskPct: num(risk), entry: num(entry), stop: num(stop), maxLev: num(lev) }), [bal, risk, entry, stop, lev]);
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet cl-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Risk kalkulyatori">
        <span className="nx-grab" aria-hidden="true" />
        <Art3D kind="stack" size={88} className="sh-art" />
        <h3>Risk kalkulyatori</h3>
        <span className="nx-mono">Stopda qancha yo'qotishni o'zingiz belgilaysiz</span>
        <div className="tool-grid2">
          <Field label="Balans" value={bal} set={setBal} suffix="$" />
          <Field label="Stopda yo'qotish" value={risk} set={setRisk} suffix="%" />
          <Field label="Kirish narxi" value={entry} set={setEntry} ph="98 900" />
          <Field label="Stop narxi" value={stop} set={setStop} ph="97 200" />
        </div>
        <span className="ct-lb cl-lb">Eng katta yelka</span>
        <div className="px-tabs" role="radiogroup" aria-label="Eng katta yelka">
          {LEVS.map((v) => <button key={v} type="button" role="radio" aria-checked={lev === v} className={lev === v ? 'on' : ''} onClick={() => setLev(v)} data-no-i18n="">{v}x</button>)}
        </div>
        {out ? (
          <section className="px-est cl-out" aria-live="polite">
            <span className="nx-mono">Pozitsiya hajmi</span>
            <p className="cl-big"><RollNum text={usd(out.notional)} from0 /><span className={out.side === 'LONG' ? 'pos' : 'neg'}>{out.side === 'LONG' ? 'Long' : 'Short'} <span data-no-i18n="">{out.leverage}x</span></span></p>
            <dl className="px-trio">
              <div><dt>Marja</dt><dd>{usd(out.margin)}</dd></div><div><dt>Stopda yo'qotish</dt><dd className="neg">−{usd(out.riskUsd)}</dd></div><div><dt>Stopgacha</dt><dd>{out.stopPct.toFixed(2)}%</dd></div>
            </dl>
            <ul className="cl-rows">
              {out.tps.map((t, k) => <Row key={k} label={`${k + 1}-maqsad`} sub={fmtPx(t.price)} cls="pos">+{usd(t.profit)}</Row>)}
              <Row label="Miqdor">{+out.qty.toPrecision(5)}</Row>
              <Row label="Taxminiy likvidatsiya">{fmtPx(out.liq)}</Row>
            </ul>
            {out.capped && <p className="tool-warn"><Ic name="warning" size={18} /><span>{`Balans yetmaydi: marja butun balansga tenglashtirildi, xavf ${usd(out.riskUsd)} ga tushdi.`}</span></p>}
          </section>
        ) : <p className="nx-note cl-wait">Kirish va stop narxini yozing, hajm shu zahoti hisoblanadi.</p>}
        <p className="nx-note">Komissiya va funding hisobga olinmagan. Bu moliyaviy maslahat emas.</p>
        <button type="button" className="nx-btn ghost" onClick={onClose}>Yopish</button>
      </div>
    </div>,
    document.body,
  );
}
