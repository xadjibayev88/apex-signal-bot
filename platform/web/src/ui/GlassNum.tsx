// Shishadan quyilgan katta raqam. Belgilar oldindan chizilgan lentada (public/ui/raqam-*.webp: 0–9, $ + − . , %), qiymat
// o'zgarsa lenta aylanadi. Lenta yuklanguncha xuddi shu shriftdagi oddiy matn turadi. Foyda — yashil, zarar — pushti lenta.
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { reducedMotion } from '../engine/reduce-motion';
import { SKIN_EVENT, currentSkin } from '../engine/theme';

const CELLS = '0123456789$+−.,%';
/** Belgilarning eni (em) — shriftning o'zidan o'lchangan. */
const WIDE: Record<string, number> = { 0: 0.663, 1: 0.392, 2: 0.564, 3: 0.604, 4: 0.634, 5: 0.616, 6: 0.623, 7: 0.507, 8: 0.623, 9: 0.62, $: 0.658, '+': 0.6, '−': 0.6, '.': 0.263, ',': 0.274, '%': 0.831, ' ': 0.24 };
type Tone = '' | 'pos' | 'neg';
const ready = new Set<string>();
const strip = (tone: Tone) => `./ui/raqam${tone ? `-${tone}` : ''}-${currentSkin() === 'dark' ? 'tun' : 'kun'}.webp`;

function useStrip(tone: Tone): boolean {
  const [ok, setOk] = useState(() => ready.has(strip(tone)));
  useEffect(() => {
    let on = true;
    const load = () => {
      const src = strip(tone);
      if (ready.has(src)) return setOk(true);
      const im = new Image();
      im.src = src;
      im.decode().then(() => { ready.add(src); if (on) setOk(true); }).catch(() => undefined); // yuklanmasa oddiy matn qoladi
    };
    load();
    window.addEventListener(SKIN_EVENT, load);
    return () => { on = false; window.removeEventListener(SKIN_EVENT, load); };
  }, [tone]);
  return ok;
}

export const GlassNum = memo(function GlassNum({ text, small = '', tone = '', quick = false, className = '' }: { text: string; /** Kichik qismi (tiyin, foiz). */ small?: string; tone?: Tone; /** Barmoq bilan surilayotganda: tez aylanadi. */ quick?: boolean; className?: string }) {
  const ok = useStrip(tone);
  const [on, setOn] = useState(() => reducedMotion());
  const once = useRef(false);
  useEffect(() => {
    if (!ok || once.current) return;
    once.current = true;
    const t = window.setTimeout(() => setOn(true), 60); // birinchi chiqishda noldan aylanib keladi
    return () => clearTimeout(t);
  }, [ok]);
  const cells = (str: string, from: number) => str.split('').map((ch, i) => {
    const d = CELLS.indexOf(ch), n = str.length - i, k = from + i;
    if (d < 0) return <i key={`p${n}`} style={{ '--w': `${WIDE[' ']}em` } as CSSProperties} />;
    return (
      <i key={`${d < 10 ? 'd' : `s${ch}`}${n}`} className={d < 10 ? '' : 'sy'} style={{ '--w': `${WIDE[ch]}em`, '--d': d < 10 ? (on ? d : 0) : d, '--k': k } as CSSProperties}><s><u /></s></i>
    );
  });
  return (
    <span className={`gn ${tone} ${quick ? 'quick' : ''} ${ok ? '' : 'wait'} ${className}`} role="img" aria-label={text + small}>
      {ok ? <>{cells(text, 0)}{small && <small aria-hidden="true">{cells(small, text.length)}</small>}</> : <span aria-hidden="true">{text}{small && <small>{small}</small>}</span>}
    </span>
  );
});
