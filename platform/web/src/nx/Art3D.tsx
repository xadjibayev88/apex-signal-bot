// Shisha buyumlar: o'zimiz chizganmiz (three.js, aurora pardalarini sindiradi) — public/ui/art/<nom>-kun|tun.webp, har biri 7–16 KB.
// Ekranga kirganda bir marta aylanib joyiga tushadi (ui/home.css `.art`), keyin tinch turadi. Buqa, ayiq va raketa — jonli (nx/Beast.tsx).
import { memo, type CSSProperties } from 'react';
import { Beast } from './Beast';
import { useSkin } from './useSkin';

export type ArtKind = 'drop' | 'candles' | 'coin' | 'stack' | 'arrow' | 'gem' | 'shield' | 'lock' | 'bell' | 'plug' | 'bull' | 'bear' | 'rocket';

export const Art3D = memo(function Art3D({ kind, size, className = '', style, run }: { kind: ArtKind; size: number; className?: string; style?: CSSProperties; run?: boolean }) {
  const skin = useSkin();
  if (kind === 'bull' || kind === 'bear' || kind === 'rocket') return <Beast kind={kind} size={size} className={className} style={style} run={run} />;
  const src = kind === 'drop' ? './ui/tomchi.webp' : `./ui/art/${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`;
  return <img className={`art art-${kind} ${className}`} style={style} src={src} alt="" aria-hidden="true" width={size} height={size} decoding="async" draggable={false} />;
});
