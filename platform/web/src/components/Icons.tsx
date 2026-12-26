// Ilovaning yagona ikonka to'plami: Phosphor Icons, chiziqli nusxa (MIT). Har belgining o'z harakati — ui/icons.css
// (bosilganda engine/press.ts tugmaga `data-play` qo'yadi). Kichik o'lchamda chiziq qalinroq: aniqligi bir xil ko'rinadi.
import { memo, type CSSProperties } from 'react';
import { GLYPHS, type IconName } from '../ui/glyphs';

export type { IconName };

const CANDLES = '<path d="M72 32v40M72 168v48"/><rect x="48" y="72" width="48" height="96" rx="12"/><path d="M184 40v40M184 152v48"/><rect x="160" y="80" width="48" height="72" rx="12"/>';
const weight = (size: number) => (size < 16 ? 23 : size < 20 ? 20 : size < 24 ? 18 : 16);

export const Ic = memo(function Ic({ name, size = 20, className = '', style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      className={`ic ic-${name} ${className}`} viewBox="0 0 256 256" width={size} height={size} aria-hidden="true" style={style}
      fill="none" stroke="currentColor" strokeWidth={weight(size)} strokeLinecap="round" strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: name === 'candles' ? CANDLES : GLYPHS[name] }}
    />
  );
});
