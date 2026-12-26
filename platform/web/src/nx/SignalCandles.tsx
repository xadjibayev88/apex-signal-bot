// Signal kartasidagi TradingView grafigi: 15m / 1s / 4s, kirish–TP–SL zonasi signal vaqtidan boshlab bo'yaladi.
// Karta ekranga kirgandagina yuklanadi, 30 soniyada yangilanadi; oxirgi sham jonli narx bilan suriladi. Yopilgan signalda (`exit`)
// sham oralig'i savdo davomiyligiga qarab tanlanadi, zona chiqish joyida tugaydi.
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtPx, type Sig } from '../state/data';
import { ProChart, type Zone } from './ProChart';
import { framesFor } from './ladder';
import { decimalsOf, type Row } from './prochart';

const TFS: [string, string, number][] = [['15m', '15 daqiqa', 900], ['1h', '1 soat', 3600], ['4h', '4 soat', 14_400]];

export function SignalCandles({ g, exit }: { g: Sig; exit?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const past = !!g.closed;
  const frames = useMemo(() => (g.closed ? framesFor(g.created, g.closed) : { list: TFS, first: '15m' }), [g.created, g.closed]);
  const [tf, setTf] = useState(frames.first);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting && e.target.getClientRects().length)) { setSeen(true); io.disconnect(); } }, { rootMargin: '120px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    let on = true;
    setRows(null);
    const load = () => fetch(`./api/candles/${g.base}?tf=${tf}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { k: Row[] }) => on && setRows(j.k))
      .catch(() => on && setRows((x) => x ?? []));
    void load();
    const t = past ? 0 : window.setInterval(() => document.visibilityState === 'visible' && void load(), 30_000);
    return () => { on = false; clearInterval(t); };
  }, [seen, g.base, tf, past]);

  const step = frames.list.find((x) => x[0] === tf)![2], tps = g.targets!.join();
  const zone = useMemo<Zone>(() => {
    const bar = (ms: number) => Math.floor((Math.floor(ms / 1000) - new Date().getTimezoneOffset() * 60) / step) * step;
    return { entry: g.entry!, stop: g.stop!, targets: tps.split(',').map(Number), hit: g.tp, long: g.side === 'LONG', from: bar(g.created), ...(g.closed ? { to: bar(g.closed), exit } : {}) };
  }, [g.entry, g.stop, tps, g.tp, g.side, g.created, g.closed, exit, step]);

  return (
    <div ref={box}>
      <ProChart rows={rows} live={past ? null : g.price} zone={zone} height={252} fmt={fmtPx} decimals={decimalsOf(g.entry!)} label={`${g.base} grafigi`} />
      <div className="nx-seg pc-tf" role="tablist" aria-label="Sham oralig'i">
        {frames.list.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tf === k} className={tf === k ? 'on' : ''} onClick={() => setTf(k)}>{l}</button>)}
      </div>
    </div>
  );
}
