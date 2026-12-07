// "Loy + kinetik shrift" uslubi: o'ng tomondagi menyu, sahifa pardasi, scroll jele effekti, hisoblagich raqam.
// G'oyalar: React Bits Elastic Slider (rezina indikator), claymorphism; Magic UI Number Ticker (hisoblagich).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { uiMotionAllowed } from '../../engine/motion';
import './clay.css';

const fxOn = () => uiMotionAllowed() && !document.documentElement.classList.contains('lite');

export interface RailItem<T extends string> { id: T; label: string; icon: (on: boolean) => ReactNode }

/** O'ng tomondagi vertikal menyu: indikator rezinadek cho'zilib sirpanadi, belgi sakraydi. */
export function RailNav<T extends string>({ tabs, active, onSelect }: { tabs: readonly RailItem<T>[]; active: T; onSelect: (id: T) => void }) {
  const idx = Math.max(0, tabs.findIndex((t) => t.id === active));
  const prev = useRef(idx);
  const [stretch, setStretch] = useState<{ n: number; dir: number }>({ n: 0, dir: 1 });
  const [hop, setHop] = useState(0);
  useEffect(() => {
    if (prev.current !== idx) {
      setStretch((s) => ({ n: s.n + 1, dir: idx > prev.current ? 1 : -1 }));
      prev.current = idx;
    }
  }, [idx]);
  return (
    <nav className="arail" style={{ '--tabs': tabs.length, '--i': idx } as CSSProperties} aria-label="Bo'limlar">
      <span className="arail-ind" aria-hidden="true">
        <span key={stretch.n} className="arail-ind-body" style={{ '--dir': stretch.dir } as CSSProperties} />
      </span>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          className={`arail-tab ${i === idx ? 'on' : ''}`}
          aria-current={i === idx ? 'page' : undefined}
          onClick={() => {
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

/** Sahifa almashganda o'ngdan (menyu tomondan) loy parda o'tadi: kinetik pardali chiqish + jele. */
export function PageCurtain({ tab }: { tab: string }) {
  const [n, setN] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (fxOn()) setN((x) => x + 1);
  }, [tab]);
  if (!n) return null;
  return <span key={n} className="curtain" aria-hidden="true"><i /><i /></span>;
}

/**
 * Scroll harakati: tez aylantirganda sahifa jeledek cho'ziladi va to'xtaganda prujinadek qaytadi;
 * ko'rinishga kirgan bloklar parda ortidan chiqadi.
 */
export function useClayScroll() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('clay');
    if (!fxOn()) return () => root.classList.remove('clay');
    let last = scrollY;
    let v = 0;
    let s = 0;
    let sv = 0;
    let raf = 0;
    let running = false;
    const tick = () => {
      const y = scrollY;
      const dy = y - last;
      last = y;
      v = v * 0.7 + dy * 0.3;
      const target = Math.max(-1, Math.min(1, v / 40));
      // prujina: s target ga yetib, ortib ketib, qaytadi
      sv += (target - s) * 0.18;
      sv *= 0.78;
      s += sv;
      root.style.setProperty('--sq', s.toFixed(4));
      if (Math.abs(s) > 0.001 || Math.abs(v) > 0.05 || Math.abs(sv) > 0.001) raf = requestAnimationFrame(tick);
      else {
        running = false;
        root.style.setProperty('--sq', '0');
        root.classList.remove('sq-on');
      }
    };
    const onScroll = () => {
      if (!running) {
        running = true;
        root.classList.add('sq-on');
        raf = requestAnimationFrame(tick);
      }
    };
    addEventListener('scroll', onScroll, { passive: true });
    const press = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest?.('button, .panel, .plan-card, .stat') as HTMLElement | null;
      if (!t || t.closest('.arail')) return;
      t.classList.remove('jelly');
      void t.offsetWidth;
      t.classList.add('jelly');
      window.setTimeout(() => t.classList.remove('jelly'), 600);
    };
    addEventListener('pointerdown', press, { passive: true });

    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (e.isIntersecting) {
          (e.target as HTMLElement).classList.add('cv-in');
          io.unobserve(e.target);
        }
      }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    const seen = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll('.tab-pane:not([hidden]) .page > *, .tab-pane:not([hidden]) .sig-row, .tab-pane:not([hidden]) .st-list > *').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight && r.bottom > 0) return; // ekrandagisi tab animatsiyasiga qoladi
        el.classList.add('cv');
        io.observe(el);
      });
    };
    const mo = new MutationObserver(() => requestAnimationFrame(scan));
    mo.observe(document.body, { childList: true, subtree: true });
    scan();
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('pointerdown', press);
      cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
      root.classList.remove('clay');
    };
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
