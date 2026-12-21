// Nur sochadigan ingichka egri chiziq (Aurora): haqiqiy natijalar ketma-ketligidan. Bir marta chiziladi (stroke-dashoffset).
import { memo, useId } from 'react';

/** Natijalar ro'yxatidan (eskisidan yangisiga) jamlangan egri chiziq qiymatlari. */
export function cumulative(results: number[]): number[] {
  const out = [0];
  for (const r of results) out.push(out[out.length - 1] + r);
  return out;
}

/** SVG polyline nuqtalaridan ("x,y x,y …") qiymatlar (y teskari: yuqori — katta). */
export function fromSpark(spark: string | undefined): number[] {
  if (!spark) return [];
  return spark.trim().split(/\s+/).map((p) => -Number(p.split(',')[1])).filter((v) => Number.isFinite(v));
}

/** values — ketma-ket qiymatlar (masalan, jamlangan natija %). 2 tadan kam bo'lsa hech narsa chizilmaydi. */
export const AuroraLine = memo(function AuroraLine({ values, height = 72, className = '' }: { values: number[]; height?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  if (values.length < 2) return null;
  const W = 300;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, 6 + (1 - (v - min) / span) * (height - 12)] as const);
  // Silliq egri (Catmull-Rom → Bezier)
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return (
    <svg className={`ao-line ${className}`} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`l${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#16D6B0" />
          <stop offset=".55" stopColor="#35D9FF" />
          <stop offset="1" stopColor="#7557F6" />
        </linearGradient>
        <linearGradient id={`f${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#35D9FF" stopOpacity=".2" />
          <stop offset="1" stopColor="#35D9FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="ao-line-fill" d={`${d} L${W} ${height} L0 ${height}Z`} fill={`url(#f${id})`} />
      <path className="ao-line-glow" d={d} stroke={`url(#l${id})`} pathLength={1} />
      <path className="ao-line-stroke" d={d} stroke={`url(#l${id})`} pathLength={1} />
      <circle className="ao-line-dot" cx={last[0]} cy={last[1]} r="3.5" />
    </svg>
  );
});
