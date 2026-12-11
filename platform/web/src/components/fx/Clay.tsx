// "Loy + kinetik shrift" uslubi: o'ng tomondagi menyu, sahifa pardasi, scroll jele effekti, hisoblagich raqam.
// G'oyalar: React Bits Elastic Slider (rezina indikator), claymorphism; Magic UI Number Ticker (hisoblagich).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { uiMotionAllowed } from '../../engine/motion';
import { GlassRefraction, useLiquidGlassOn } from '../LiquidGlass';
import './clay.css';
import './bottom-nav.css';

const fxOn = () => uiMotionAllowed() && !document.documentElement.classList.contains('lite');

export interface RailItem<T extends string> { id: T; label: string; icon: (on: boolean) => ReactNode }

/** O'ng tomondagi vertikal menyu: indikator rezinadek cho'zilib sirpanadi, belgi sakraydi. */
export function RailNav<T extends string>({ tabs, active, onSelect }: { tabs: readonly RailItem<T>[]; active: T; onSelect: (id: T) => void }) {
  const idx = Math.max(0, tabs.findIndex((t) => t.id === active));
  const prev = useRef(idx);
  const [stretch, setStretch] = useState<{ n: number; dir: number }>({ n: 0, dir: 1 });
  const [hop, setHop] = useState(0);
  const glass = useLiquidGlassOn();
  // Faol tugma ikkinchi marta bosilganda menyu shu tugma ichiga yig'iladi; yig'ilgan tugma bosilsa qayta ochiladi
  const [min, setMin] = useState(() => {
    try { return localStorage.getItem('apex.railMin') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('apex.railMin', min ? '1' : '0'); } catch { /* e'tiborsiz */ }
  }, [min]);
  useEffect(() => {
    if (prev.current !== idx) {
      setStretch((s) => ({ n: s.n + 1, dir: idx > prev.current ? 1 : -1 }));
      prev.current = idx;
    }
  }, [idx]);
  return (
    <nav className={`arail${min ? ' min' : ''}${glass ? ' lg-on' : ''}`} style={{ '--tabs': tabs.length, '--i': idx } as CSSProperties} aria-label="Bo'limlar">
      {glass && <GlassRefraction radius={36} bezel={22} />}
      <span className="arail-ind" aria-hidden="true">
        <span key={stretch.n} className="arail-ind-body" style={{ '--dir': stretch.dir } as CSSProperties} />
      </span>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          className={`arail-tab ${i === idx ? 'on arail-pf' : ''}`}
          aria-current={i === idx ? 'page' : undefined}
          aria-expanded={i === idx ? !min : undefined}
          tabIndex={min && i !== idx ? -1 : undefined}
          onClick={() => {
            // Pastki gorizontal menyu (2026-12-11): yig'ilish yo'q — faol tugma qayta bosilsa hech narsa bo'lmaydi.
            if (min) setMin(false);
            if (i === idx) return;
            setHop((h) => h + 1);
            onSelect(t.id);
          }}
        >
          <span key={i === idx ? hop : 0} className="arail-ico">{t.icon(i === idx)}</span>
          <small>{t.label}</small>
        </button>
      ))}
    </nav>
  );
}

/** Sahifa almashganda eski va yangi sahifa chegarasi bo'ylab o'ngdan chapga yuradigan ingichka loy chiziq. */
export function WipeEdge() {
  return <span className="wipe-edge" aria-hidden="true" />;
}

/**
 * Scroll harakati: tez aylantirganda sahifa jeledek cho'ziladi va to'xtaganda prujinadek qaytadi;
 * ko'rinishga kirgan bloklar parda ortidan chiqadi.
 */
export function useClayScroll() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('clay');
    // Jele/prujina scroll va har DOM o'zgarishida skanerlash olib tashlandi: ilova qotmasin (2026-12-08)
    return () => root.classList.remove('clay');
  }, []);
}

/** Hisoblagich raqam (B uslub): har bir raqam ustuni aylanib, o'z joyida to'xtaydi. */
export function Odometer({ value, decimals = 0, prefix = '', suffix = '', signed = false }: {
  value: number; decimals?: number; prefix?: string; suffix?: string; signed?: boolean;
}) {
  const abs = Math.abs(value).toFixed(decimals);
  const sg = value < 0 && Number(abs) !== 0 ? '−' : signed && Number(abs) > 0 ? '+' : '';
  const text = `${prefix}${sg}${abs}${suffix}`;
  const ref = useRef<HTMLSpanElement>(null);
  const [armed, setArmed] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || armed) return;
    if (!fxOn()) {
      setArmed(true);
      return;
    }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        io.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => setArmed(true)));
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [armed]);
  let k = 0;
  return (
    <span ref={ref} className="odo" aria-label={text}>
      {[...text].map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={`c${i}`} className="odo-ch" aria-hidden="true">{ch}</span>;
        const d = armed ? Number(ch) : 0;
        const at = k++;
        return (
          <span key={`d${i}`} className="odo-d" aria-hidden="true">
            <span className="odo-col" style={{ '--v': d, '--k': at } as CSSProperties}>
              {'0123456789'.split('').map((x) => <span key={x}>{x}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Fonda suzuvchi loy pufakchalar. */
export function ClayBubbles() {
  return <div className="clay-bubbles" aria-hidden="true"><i /><i /><i /><i /><i /></div>;
}
