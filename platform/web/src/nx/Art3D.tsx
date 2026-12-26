// Shisha buyumlar: o'zimiz chizganmiz (three.js, aurora pardalarini sindiradi) — public/ui/art/<nom>-kun|tun.webp, har biri 7–16 KB.
// Ekranga kirganda bir marta aylanib joyiga tushadi (ui/icons.css emas, ui/home.css `.art`), keyin tinch turadi.
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { SKIN_EVENT, currentSkin, type Skin } from '../engine/theme';

export type ArtKind = 'drop' | 'candles' | 'coin' | 'stack' | 'arrow' | 'gem' | 'shield' | 'lock' | 'bell' | 'plug' | 'bull' | 'bear' | 'rocket';

export function useSkin(): Skin {
  const [s, set] = useState<Skin>(currentSkin);
  useEffect(() => {
    const on = () => set(currentSkin());
    window.addEventListener(SKIN_EVENT, on);
    return () => window.removeEventListener(SKIN_EVENT, on);
  }, []);
  return s;
}

export const Art3D = memo(function Art3D({ kind, size, className = '', style }: { kind: ArtKind; size: number; className?: string; style?: CSSProperties }) {
  const skin = useSkin();
  const src = kind === 'drop' ? './ui/tomchi.webp' : `./ui/art/${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`;
  return <img className={`art art-${kind} ${className}`} style={style} src={src} alt="" aria-hidden="true" width={size} height={size} decoding="async" draggable={false} />;
});
