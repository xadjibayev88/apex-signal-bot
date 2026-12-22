// Signal kartasidagi mini-grafik: so'nggi 24 soat (15 daqiqalik shamlar) yopilish narxi,
// kirish, TP va SL chiziqlari. Karta ekranga kirgandagina yuklanadi, 60 soniyada yangilanadi.
import { useEffect, useRef, useState } from 'react';
import { T } from '../i18n/T';
import { fmtPx } from '../state/data';

interface Spark { c: number[]; h: number; l: number }

const W = 300;
const H = 110;
const PAD = 6;

export function SignalChart({ base, entry, stop, targets, hit, long }: { base: string; entry: number; stop: number; targets: number[]; hit: number; long: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Spark | null>(null);
  const [fail, setFail] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting && e.target.getClientRects().length)) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: '120px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    let alive = true;
    const load = () =>
      fetch(`./api/spark/${base}?tf=15m`, { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j: Spark) => alive && j.c?.length > 1 && setData(j))
        .catch(() => alive && setFail(true));
    void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [seen, base]);

  if (fail && !data) return null;
  if (!data) return <div ref={box} className="sch sch-skel" aria-hidden="true" />;

  const c = data.c;
  const tp1 = targets[0];
  const vals = [...c, entry, stop, ...(tp1 != null ? [tp1] : [])];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || hi * 0.01 || 1;
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - PAD * 2);
  const x = (i: number) => (i / (c.length - 1)) * W;
  const pts = c.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = c[c.length - 1];
  const up = long ? last >= entry : last <= entry;
  const inRange = (v: number) => v >= lo && v <= hi;

  return (
    <div ref={box} className={`sch ${up ? 'up' : 'down'}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`sch-${base}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity=".22" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line className="sch-l sl" x1="0" x2={W} y1={y(stop)} y2={y(stop)} />
        {targets.map((t, i) => inRange(t) && <line key={i} className={`sch-l tp ${i < hit ? 'hit' : ''}`} x1="0" x2={W} y1={y(t)} y2={y(t)} />)}
        <line className="sch-l en" x1="0" x2={W} y1={y(entry)} y2={y(entry)} />
        <polygon className="sch-area" points={`0,${H} ${pts} ${W},${H}`} fill={`url(#sch-${base})`} />
        <polyline className="sch-line" points={pts} pathLength={1} />
      </svg>
      <span className="sch-dot" style={{ top: `${(y(last) / H) * 100}%` }} />
      <span className="sch-tag sl" style={{ top: `${(y(stop) / H) * 100}%` }}>SL</span>
      {tp1 != null && inRange(tp1) && <span className="sch-tag tp" style={{ top: `${(y(tp1) / H) * 100}%` }}>TP1</span>}
      <span className="sch-tag en" style={{ top: `${(y(entry) / H) * 100}%` }}><T s="Kirish|narx" /></span>
      <span className="sch-cap"><span>24 soat</span> · {fmtPx(last)}</span>
    </div>
  );
}
