// Hisob grafigi: maydonli chiziq, barmoq (yoki strelka tugmalari) bilan nuqtani ko'rish. Birinchi chiqishda shisha munchoq
// chiziq bo'ylab yugurib uni chizadi (bir marta).
import { memo, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { haptic } from '../engine/tgui';
import { place, sample, smooth, type Pt } from './chart';
import { uiMotionAllowed } from '../engine/motion';

const W = 360;
/** Oxirgi nuqta (munchoq turadigan joy) chetga tegmaydi, bo'yoq esa o'ng devorgacha boradi. */
const R = W - 16;
const N = 48;
const MORPH_MS = 420;

/** Davr almashganda eski chiziq yangisiga oqib o'tadi (21ar/open-ui, shot 1377). Oxirgi kadr doim haqiqiy nuqtalardan. */
function useMorph(d: string, ys: number[]): string {
  const prev = useRef<{ d: string; ys: number[] } | null>(null);
  const [frame, setFrame] = useState<{ to: string; d: string } | null>(null);
  useLayoutEffect(() => {
    const was = prev.current;
    prev.current = { d, ys };
    if (!was || was.d === d || was.ys.length < 2 || ys.length < 2 || !uiMotionAllowed()) return;
    const a = sample(was.ys, N), b = sample(ys, N);
    const at = (k: number) => smooth(a.map((y, i) => [(i / (N - 1)) * R, y + (b[i] - y) * k] as const));
    setFrame({ to: d, d: at(0) });
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - t0) / MORPH_MS);
      setFrame(t < 1 ? { to: d, d: at(1 - (1 - t) ** 4) } : null);
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  return frame?.to === d ? frame.d : d;
}

const DRAW = { duration: 1100, easing: 'cubic-bezier(.45, 0, .2, 1)' };

const FILL = { duration: 1300, easing: 'cubic-bezier(.23, 1, .32, 1)' };
const SLOSH = { duration: 900, easing: 'ease-out' };

/** Chiziq chapdan ochiladi, munchoq o'sha tezlikda uning uchida yuradi: ikkalasi bitta vaqt o'qida.
 *  Suyuq grafik esa idishdagidek pastdan to'ladi, davr almashganda bir chayqaladi. */
function useDraw(box: { current: HTMLDivElement | null }, ys: number[], ok: boolean, liquid: boolean, d: string) {
  const done = useRef(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!ok || done.current || !el || !uiMotionAllowed() || !el.getClientRects().length) return;
    done.current = true;
    const w = el.clientWidth * (R / W), y = sample(ys, N), end = y[N - 1];
    if (liquid) {
      el.querySelector('svg')!.animate([{ transform: 'scaleY(.04)' }, { transform: 'scaleY(1.09)', offset: 0.5 }, { transform: 'scaleY(.97)', offset: 0.72 }, { transform: 'none' }], FILL);
      el.querySelector('.px-chart-dot')!.animate([{ opacity: 0, transform: 'translateY(60px) scale(.4)' }, { opacity: 0, transform: 'translateY(30px) scale(.4)', offset: 0.45 }, { opacity: 1, transform: 'none' }], FILL);
      return;
    }
    el.querySelector('svg')!.animate([{ clipPath: 'inset(-20px 100% -20px -4px)' }, { clipPath: 'inset(-20px -20px -20px -4px)' }], DRAW);
    el.querySelector('.px-chart-dot')!.animate(y.map((v, i) => ({ transform: `translate(${(i / (N - 1) - 1) * w}px, ${v - end}px)` })), DRAW);
  }, [ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = useRef(d);
  useLayoutEffect(() => {
    if (last.current === d) return;
    last.current = d;
    if (liquid && uiMotionAllowed()) box.current?.querySelector('svg')?.animate([{ transform: 'none' }, { transform: 'skewY(-3.4deg)', offset: 0.22 }, { transform: 'skewY(2.2deg)', offset: 0.5 }, { transform: 'skewY(-1deg)', offset: 0.76 }, { transform: 'none' }], SLOSH);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const AreaChart = memo(function AreaChart({ pts, height = 150, up = true, label, onPick, liquid = false, fmt = (v) => `$${v.toFixed(2)}` }: { pts: Pt[]; height?: number; up?: boolean; label: string; onPick?: (p: Pt | null) => void; /** Chiziq emas, idishdagi suyuqlik. */ liquid?: boolean; fmt?: (v: number) => string }) {
  const id = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const xy = pts.length < 2 ? [] : place(pts.map((p) => p.v), R, height, 14);
  const to = smooth(xy);
  const d = useMorph(to, xy.map((p) => p[1]));
  useDraw(box, xy.map((p) => p[1]), xy.length > 1, liquid, to);
  if (pts.length < 2) return null;
  const pick = (i: number | null) => {
    if (i === at) return;
    if (i != null) haptic();
    setAt(i);
    onPick?.(i == null ? null : pts[i]);
  };
  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    pick(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / (r.width * (R / W))) * (pts.length - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    pick(Math.max(0, Math.min(pts.length - 1, (at ?? pts.length - 1) + step)));
  };
  const i = Math.min(at ?? pts.length - 1, pts.length - 1);
  const cut = `inset(-20px ${100 - (xy[i][0] / W) * 100}% -20px -20px)`;
  return (
    <div
      ref={box} className={`px-chart ${liquid ? 'tank' : ''} ${up ? 'up' : 'dn'} ${at != null ? 'pick' : ''}`} style={{ height }} role="slider" tabIndex={0} aria-label={label}
      aria-valuemin={0} aria-valuemax={pts.length - 1} aria-valuenow={i} aria-valuetext={fmt(pts[i].v)}
      onPointerDown={move} onPointerMove={(e) => (e.pointerType !== 'mouse' || e.buttons || at != null ? move(e) : undefined)}
      onPointerUp={() => pick(null)} onPointerLeave={() => pick(null)} onPointerCancel={() => pick(null)} onKeyDown={key} onBlur={() => pick(null)}
    >
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--c-top)" /><stop offset="1" stopColor="var(--c-top)" stopOpacity="0" />
          </linearGradient>
          {liquid && <linearGradient id={`l${id}`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#16D6B0" /><stop offset=".36" stopColor="#35C6FF" /><stop offset=".7" stopColor="#5C6CFF" /><stop offset="1" stopColor="#9A78FF" /></linearGradient>}
        </defs>
        {liquid && <path className={`px-chart-liq ${at != null ? 'px-chart-later' : ''}`} d={`${d} H${W} V${height + 30} H0Z`} style={{ fill: `url(#l${id})` }} />}
        <path className={`px-chart-fill ${at != null ? 'px-chart-later' : ''}`} d={`${d} H${W} V${height} H0Z`} style={{ fill: `url(#a${id})` }} />
        <path className={`px-chart-under ${at != null ? 'px-chart-later' : ''}`} d={d} />
        <path className={`px-chart-line ${at != null ? 'px-chart-later' : ''}`} d={d} />
      </svg>
      {at != null && <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="px-chart-cut" aria-hidden="true" style={{ clipPath: cut }}><path className="px-chart-line px-chart-now" d={d} /></svg>}
      {at != null && <span className="px-chart-x" style={{ left: `${(xy[i][0] / W) * 100}%` }} />}
      <span className="px-chart-dot" style={{ left: `${(xy[i][0] / W) * 100}%`, top: xy[i][1] }} />
    </div>
  );
});
