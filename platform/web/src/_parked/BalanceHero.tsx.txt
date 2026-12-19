// «B · Aurora» bosh kartasi (egasi 2026-12-19): balans, bugungi o'zgarish, To'ldirish / Yechish.
// Raqam 0 dan sanab chiqadi (kam harakat rejimida darhol), karta ichida aurora nur sekin suzadi.
import { useEffect, useRef, useState } from 'react';
import { accountApi } from '../state/account';
import { reducedMotion } from '../engine/reduce-motion';
import './balance-hero.css';

type W = { balance: number; pendingDeposit: number; premium: boolean };

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(reducedMotion() ? value : 0);
  const from = useRef(reducedMotion() ? value : 0);
  useEffect(() => {
    const a = from.current;
    if (reducedMotion() || a === value) { setShown(value); from.current = value; return; }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1100);
      setShown(a + (value - a) * (1 - Math.pow(1 - k, 4)));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{'$' + shown.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</>;
}

export function BalanceHero({ weekPnl }: { weekPnl?: number }) {
  const [w, setW] = useState<W | null>(null);
  useEffect(() => {
    let live = true;
    accountApi<W>('wallet').then((r) => { if (live && r.ok && r.body) setW(r.body); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const go = (q: string) => { location.hash = `#/wallet${q}`; };
  return (
    <section className="bh" aria-label="Balans">
      <span className="bh-glow" aria-hidden="true" />
      <div className="bh-top">
        <small>Umumiy balans</small>
        {w?.premium && <span className="bh-tag">Avto-savdo faol</span>}
      </div>
      <div className="bh-num"><CountUp value={w?.balance ?? 0} /></div>
      {typeof weekPnl === 'number' && (
        <span className={`bh-pill ${weekPnl < 0 ? 'neg' : ''}`}>
          {weekPnl >= 0 ? '+' : ''}{weekPnl.toFixed(1)}% shu hafta signallarda
        </span>
      )}
      <div className="bh-acts">
        <button type="button" className="bh-btn solid" onClick={() => go('')}>To'ldirish</button>
        <button type="button" className="bh-btn" onClick={() => go('')} disabled={!w || w.balance <= 0}>Yechish</button>
      </div>
    </section>
  );
}
