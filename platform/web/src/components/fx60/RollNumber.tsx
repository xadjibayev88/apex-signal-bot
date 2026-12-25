// Raqam g'altagi (60fps «Total Credits» effekti): har bir raqam ustuni yangi qiymatga aylanadi,
// aylanayotganda xiralashadi. Kam harakat rejimida darhol almashadi.
import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../../engine/reduce-motion';
import './fx60.css';

const DIGITS = '0123456789';

export function RollNumber({ value, decimals = 2, prefix = '', suffix = '', group = ',', className = '' }: {
  value: number; decimals?: number; prefix?: string; suffix?: string; group?: string; className?: string;
}) {
  const text = prefix + Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/,/g, group) + suffix;
  const signed = value < 0 ? '−' + text : text;
  const [spin, setSpin] = useState(false);
  const first = useRef(true);
  const [shown, setShown] = useState(() => (reducedMotion() ? signed : signed.replace(/\d/g, '0')));
  useEffect(() => {
    if (reducedMotion()) { setShown(signed); return; }
    const t0 = window.setTimeout(() => { setShown(signed); setSpin(true); }, first.current ? 120 : 0);
    first.current = false;
    const t1 = window.setTimeout(() => setSpin(false), 1000);
    return () => { clearTimeout(t0); clearTimeout(t1); };
  }, [signed]);
  return (
    <span className={`rn ${spin ? 'spin' : ''} ${className}`} role="img" aria-label={signed}>
      {shown.split('').map((ch, i) => {
        const d = DIGITS.indexOf(ch);
        if (d < 0) return <span key={`s${i}`} className="rn-s" aria-hidden="true">{ch}</span>;
        return (
          <span key={`d${shown.length - i}`} className="rn-c" aria-hidden="true">
            <span className="rn-col" style={{ transform: `translateY(${-d * 10}%)`, transitionDelay: `${(shown.length - i) * 35}ms` }}>
              {DIGITS.split('').map((x) => <span key={x}>{x}</span>)}
            </span>
            <span className="rn-ghost">0</span>
          </span>
        );
      })}
    </span>
  );
}
