// Hisob grafigi: maydonli chiziq, barmoq (yoki strelka tugmalari) bilan nuqtani ko'rish.
import { memo, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { haptic } from '../engine/tgui';
import { place, smooth, type Pt } from './chart';

const W = 360;

export const AreaChart = memo(function AreaChart({ pts, height = 150, up = true, label, onPick }: { pts: Pt[]; height?: number; up?: boolean; label: string; onPick?: (p: Pt | null) => void }) {
  const id = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  if (pts.length < 2) return null;
  const xy = place(pts.map((p) => p.v), W, height, 14);
  const d = smooth(xy);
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
  const i = at ?? pts.length - 1;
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
        <path className="px-chart-fill" d={`${d} L${W} ${height} L0 ${height}Z`} fill={`url(#a${id})`} />
        <path className="px-chart-line" d={d} />
      </svg>
      {at != null && <span className="px-chart-x" style={{ left: `${(xy[i][0] / W) * 100}%` }} />}
      <span className="px-chart-dot" style={{ left: `${(xy[i][0] / W) * 100}%`, top: xy[i][1] }} />
    </div>
  );
});
