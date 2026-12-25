// Soat interfeysi uslubidagi mikro-effektlar (egasi yuborgan reel, 2026-12-08).
// Hammasi yengil: faqat transform/opacity, bir martalik yoki juda kichik; bosish effekti yo'q.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './watch.css';

/** Raqamlar barabandek aylanib almashadi (narx, foiz). */
export function RollNum({ text }: { text: string }) {
  const chars = text.split('');
  return (
    <span className="rn" role="img" aria-label={text}>
      {chars.map((c, i) => {
        const key = chars.length - i; // o'ngdan sanaladi — ustunlar joyida qoladi
        if (c < '0' || c > '9') return <span key={`s${key}`} className="rn-c" aria-hidden="true">{c === ' ' ? '\u00a0' : c}</span>;
        return (
          <span key={`d${key}`} className="rn-d" aria-hidden="true">
            <span className="rn-s" style={{ transform: `translateY(${-Number(c)}em)` }}>
              {'0123456789'.split('').map((n) => <span key={n}>{n}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

const TICKS = 30;

/** Narx o'lchagichi: Stop'dan oxirgi TP gacha shkala, kirish nuqtasi va hozirgi narx belgisi. */
export function PriceMeter({ stop, entry, targets, price, hit }: { stop: number; entry: number; targets: number[]; price: number; hit: number }) {
  const end = targets[targets.length - 1];
  if (end == null || end === stop) return null;
  const f = (v: number) => Math.max(0, Math.min(1, (v - stop) / (end - stop)));
  const fe = f(entry);
  const fp = f(price);
  const good = fp >= fe;
  const a = Math.min(fe, fp);
  const b = Math.max(fe, fp);
  return (
    <div className={`pm ${good ? 'good' : 'bad'}`} aria-hidden="true">
      <div className="pm-ticks">
        {Array.from({ length: TICKS }, (_, k) => {
          const t = k / (TICKS - 1);
          return <i key={k} className={t >= a - 0.001 && t <= b + 0.001 ? 'on' : ''} />;
        })}
      </div>
      <span className="pm-mark entry" style={{ left: `${fe * 100}%` }} />
      {targets.map((t, i) => (
        <span key={i} className={`pm-tp ${i < hit ? 'hit' : ''}`} style={{ left: `${f(t) * 100}%` }}>TP{i + 1}</span>
      ))}
      <span className="pm-sl">SL</span>
      <span className="pm-now" style={{ left: `${fp * 100}%` }} />
    </div>
  );
}

/** Surib tasdiqlash: tugmani oxirigacha sursangiz amal bajariladi (tasodifiy bosishdan himoya). */
export function SwipeConfirm({ label, busyLabel, busy, onConfirm }: { label: string; busyLabel: string; busy: boolean; onConfirm: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const start = useRef(0);
  const max = () => (track.current ? track.current.clientWidth - 52 : 200);
  useEffect(() => {
    if (!busy) setX(0);
  }, [busy]);
  return (
    <div ref={track} className={`swc ${drag ? 'drag' : ''} ${busy ? 'busy' : ''}`} style={{ '--p': x / max() } as CSSProperties}>
      <span className="swc-fill" style={{ width: `${x + 48}px` }} />
      <span className="swc-label">{busy ? busyLabel : label}</span>
      <button
        type="button"
        className="swc-knob"
        aria-label={label}
        disabled={busy}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={(e) => {
          start.current = e.clientX - x;
          setDrag(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag) return;
          setX(Math.max(0, Math.min(max(), e.clientX - start.current)));
        }}
        onPointerUp={() => {
          setDrag(false);
          if (x >= max() * 0.88) {
            setX(max());
            onConfirm();
          } else setX(0);
        }}
        onPointerCancel={() => {
          setDrag(false);
          setX(0);
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </div>
  );
}

/** So'nggi signallar natijasi nuqtalar to'rida: yashil — foyda, qizil — stop, kulrang — zararsiz. */
export function ResultDots({ rows }: { rows: { id: number; result: number }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setInView(true);
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting && e.target.getClientRects().length)) {
        setInView(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const list = rows.slice(0, 40).reverse();
  const w = list.filter((r) => r.result > 0.0001).length;
  return (
    <section className="panel rdots-panel">
      <div className="panel-h"><b>Natijalar seriyasi</b><span className="muted">{`${w} / ${list.length} foyda`}</span></div>
      <div ref={ref} className={`rdots ${inView ? 'in' : ''}`}>
        {list.map((r, i) => (
          <i key={r.id} className={r.result > 0.0001 ? 'w' : r.result < -0.0001 ? 'l' : ''} style={{ '--k': i } as CSSProperties} />
        ))}
      </div>
    </section>
  );
}

/** Chiziqli shkala: qiymat maqsadga qancha yaqin (masalan balans → Premium chegarasi). */
export function TickMeter({ value, max, label, done }: { value: number; max: number; label: string; done: string }) {
  const f = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const on = Math.round(f * (TICKS - 1));
  return (
    <div className="tm">
      <div className="tm-h"><small>{label}</small><b>{f >= 1 ? done : `${Math.round(f * 100)}%`}</b></div>
      <div className="tm-ticks" aria-hidden="true">
        {Array.from({ length: TICKS }, (_, k) => <i key={k} className={k <= on && f > 0 ? 'on' : ''} style={{ '--k': k } as CSSProperties} />)}
      </div>
    </div>
  );
}

/** Obuna muddati halqasi: qolgan kunlar, strelka bilan (soatdagi kompas kabi). */
export function DaysRing({ expiresAt, total, size = 92 }: { expiresAt: number; total: number; size?: number }) {
  const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 86400000));
  const f = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <span className="dring" style={{ width: size, height: size, '--f': f } as CSSProperties} role="img" aria-label={`${left} kun qoldi`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="dring-bg" />
        <circle cx="50" cy="50" r={r} className="dring-fg" strokeDasharray={c} style={{ strokeDashoffset: c * (1 - f) }} />
      </svg>
      <span className="dring-needle" style={{ transform: `rotate(${f * 360}deg)` }} />
      <span className="dring-t"><b>{left}</b><small>kun</small></span>
    </span>
  );
}

/** Ro'yxat bandlari ko'rinishga kirganda birin-ketin chiqadi (bir marta). */
export function useSeq<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return void el.classList.add('wseq-in');
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting && e.target.getClientRects().length)) {
        el.classList.add('wseq-in');
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}
