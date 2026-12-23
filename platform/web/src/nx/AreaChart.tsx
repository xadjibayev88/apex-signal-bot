// Hisob grafigi: maydonli chiziq, barmoq (yoki strelka tugmalari) bilan nuqtani ko'rish.
import { memo, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { haptic } from '../engine/tgui';
import { place, sample, smooth, type Pt } from './chart';
import { uiMotionAllowed } from '../engine/motion';

const W = 360;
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
    const at = (k: number) => smooth(a.map((y, i) => [(i / (N - 1)) * W, y + (b[i] - y) * k] as const));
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

export const AreaChart = memo(function AreaChart({ pts, height = 150, up = true, label, onPick }: { pts: Pt[]; height?: number; up?: boolean; label: string; onPick?: (p: Pt | null) => void }) {
  const id = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const xy = pts.length < 2 ? [] : place(pts.map((p) => p.v), W, height, 14);
  const d = useMorph(smooth(xy), xy.map((p) => p[1]));
  if (pts.length < 2) return null;
  const pick = (i: number | null) => {
    if (i === at) return;
    if (i != null) haptic();
    setAt(i);
    onPick?.(i == null ? null : pts[i]);
  };
  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    pick(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)))));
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
      ref={box} className={`px-chart ${up ? 'up' : 'dn'} ${at != null ? 'pick' : ''}`} style={{ height }} role="slider" tabIndex={0} aria-label={label}
      aria-valuemin={0} aria-valuemax={pts.length - 1} aria-valuenow={i} aria-valuetext={`$${pts[i].v.toFixed(2)}`}
      onPointerDown={move} onPointerMove={(e) => (e.pointerType !== 'mouse' || e.buttons || at != null ? move(e) : undefined)}
      onPointerUp={() => pick(null)} onPointerLeave={() => pick(null)} onPointerCancel={() => pick(null)} onKeyDown={key} onBlur={() => pick(null)}
    >
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--c)" stopOpacity=".34" /><stop offset=".55" stopColor="var(--c)" stopOpacity=".09" /><stop offset="1" stopColor="var(--c)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className={`px-chart-fill ${at != null ? 'px-chart-later' : ''}`} d={`${d} L${W} ${height} L0 ${height}Z`} fill={`url(#a${id})`} />
        <path className={`px-chart-line ${at != null ? 'px-chart-later' : ''}`} d={d} />
      </svg>
      {at != null && <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="px-chart-cut" aria-hidden="true" style={{ clipPath: cut }}><path className="px-chart-line px-chart-now" d={d} /></svg>}
      {at != null && <span className="px-chart-x" style={{ left: `${(xy[i][0] / W) * 100}%` }} />}
      <span className="px-chart-dot" style={{ left: `${(xy[i][0] / W) * 100}%`, top: xy[i][1] }} />
    </div>
  );
});
