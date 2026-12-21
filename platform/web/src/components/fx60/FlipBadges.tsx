// Aylanib ochiladigan dumaloq statistikalar (60fps «Wrapped» effekti): avval bo'sh doiralar
// prujina bilan chiqadi, keyin birin-ketin tanga kabi aylanib, ichidagi raqam ko'rinadi.
import { useEffect, useState } from 'react';
import { reducedMotion } from '../../engine/reduce-motion';
import './fx60.css';

export type Badge = { top: string; big: string; bottom: string; tone?: 'pos' | 'neg' };

export function FlipBadges({ items }: { items: Badge[] }) {
  const [open, setOpen] = useState(reducedMotion());
  useEffect(() => {
    if (reducedMotion()) return;
    const t = window.setTimeout(() => setOpen(true), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`fb ${open ? 'open' : ''}`}>
      {items.map((b, i) => (
        <div key={b.top + b.bottom} className="fb-c" style={{ ['--k' as string]: i }}>
          <div className="fb-in">
            <span className="fb-back" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
            <span className={`fb-front ${b.tone ?? ''}`}>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <defs>
                  <path id={`fbt${i}`} d="M 16 50 A 34 34 0 0 1 84 50" />
                  <path id={`fbb${i}`} d="M 14 52 A 36 36 0 0 0 86 52" />
                </defs>
                <text><textPath href={`#fbt${i}`} startOffset="50%" textAnchor="middle">{b.top}</textPath></text>
                <text><textPath href={`#fbb${i}`} startOffset="50%" textAnchor="middle">{b.bottom}</textPath></text>
              </svg>
              <b>{b.big}</b>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
