// Shisha shakllar. Hammasi jonli 3D (nx/Beast.tsx): egasi 2026-12-26. Faqat tomchi, qulf va qo'ng'iroq — harakatsiz rasm, ular ekranga
// kirganda bir marta aylanib joyiga tushadi (ui/home.css `.art`).
import { memo, type CSSProperties } from 'react';
import { Beast } from './Beast';
import type { LiveKind } from '../ui/beastPaint';
import { useSkin } from './useSkin';

type StillKind = 'drop' | 'lock' | 'bell';
export type ArtKind = StillKind | LiveKind;
const still = (k: ArtKind): k is StillKind => k === 'drop' || k === 'lock' || k === 'bell';

export const Art3D = memo(function Art3D({ kind, size, className = '', style, run }: { kind: ArtKind; size: number; className?: string; style?: CSSProperties; run?: boolean }) {
  const skin = useSkin();
  if (!still(kind)) return <Beast kind={kind} size={size} className={className} style={style} run={run} />;
  const src = kind === 'drop' ? './ui/tomchi.webp' : `./ui/art/${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`;
  return <img className={`art art-${kind} ${className}`} style={style} src={src} alt="" aria-hidden="true" width={size} height={size} decoding="async" draggable={false} />;
});
