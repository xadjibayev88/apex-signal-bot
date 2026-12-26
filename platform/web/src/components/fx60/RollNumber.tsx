// Raqam g'altagi: har bir raqam ustuni yangi qiymatga aylanib tushadi. Kam harakat rejimida darhol almashadi.
import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../../engine/reduce-motion';

const DIGITS = '0123456789';

/** Tayyor matn ichidagi raqamlar aylanadi, qolgan belgilar joyida turadi. `from0` — birinchi chiqishda noldan. */
export function RollNum({ text, from0 = false, className = '' }: { text: string; from0?: boolean; className?: string }) {
  const [shown, setShown] = useState(() => (from0 && !reducedMotion() ? text.replace(/\d/g, '0') : text));
  const [spin, setSpin] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current && !from0) { first.current = false; return; }
    if (reducedMotion()) { setShown(text); return; }
    const t0 = window.setTimeout(() => { setShown(text); setSpin(true); }, first.current ? 120 : 0);
    first.current = false;
    const t1 = window.setTimeout(() => setSpin(false), 1000);
    return () => { clearTimeout(t0); clearTimeout(t1); };
  }, [text, from0]);
  return (
    <span className={`rn ${spin ? 'spin' : ''} ${className}`} role="img" aria-label={text}>
      {shown.split('').map((ch, i) => {
        const d = DIGITS.indexOf(ch), key = shown.length - i; // o'ngdan sanaladi: ustunlar joyida qoladi
        if (d < 0) return <span key={`s${key}`} className="rn-s" aria-hidden="true">{ch}</span>;
        return (
          <span key={`d${key}`} className="rn-c" aria-hidden="true">
            <span className="rn-col" style={{ transform: `translateY(${-d * 10}%)`, transitionDelay: `${key * 30}ms` }}>
              {DIGITS.split('').map((x) => <span key={x}>{x}</span>)}
            </span>
            <span className="rn-ghost">0</span>
          </span>
        );
      })}
    </span>
  );
}

export function RollNumber({ value, decimals = 2, prefix = '', suffix = '', group = ',', className = '' }: {
  value: number; decimals?: number; prefix?: string; suffix?: string; group?: string; className?: string;
}) {
  const text = prefix + Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/,/g, group) + suffix;
  return <RollNum text={value < 0 ? '−' + text : text} from0 className={className} />;
}
