// 3D shakllar. Kirish, qulf, sozlash ustasi va AI salomida butun ekran foni. Bo'lim sahifalarida yo'q: suzuvchi shakllar
// matn va kartalar ustiga chiqib qolardi (egasi 2026-12-23), u yerda shakl kartaning o'zida turadi (Art3D). Bosishni to'smaydi.
import { memo, type CSSProperties } from 'react';
import { Art3D, type ArtKind } from './Art3D';

/** x — markaz (%), y — markaz (svh), s — o'lcham (px), d — chuqurlik (1 yaqin … 3 uzoq). */
type Item = { k: ArtKind; x: number; y: number; s: number; d: 1 | 2 | 3 };
const SETS: Record<string, Item[]> = {
  wizard: [{ k: 'dial', x: 88, y: 60, s: 150, d: 2 }, { k: 'gem', x: 8, y: 72, s: 128, d: 2 }, { k: 'stack', x: 60, y: 82, s: 104, d: 3 }],
  login: [{ k: 'candles', x: 82, y: 23, s: 116, d: 2 }, { k: 'gem', x: 13, y: 27, s: 104, d: 2 }, { k: 'coin', x: 52, y: 14, s: 74, d: 3 }],
  ai: [{ k: 'orbit', x: 10, y: 17, s: 104, d: 2 }, { k: 'bolt', x: 91, y: 24, s: 100, d: 2 }],
};

export const Scene3D = memo(function Scene3D({ tab }: { tab: string }) {
  const set = SETS[tab];
  if (!set) return null;
  return (
    <div className="s3d" aria-hidden="true">
      {set.map((o, i) => (
        <span key={`${tab}-${o.k}`} className={`s3d-i d${o.d}`} style={{ '--x': `${o.x}%`, '--y': `${o.y}svh`, '--s': `${o.s}px`, '--n': i } as CSSProperties}>
          <Art3D kind={o.k} size={o.s} delay={i * 350} />
        </span>
      ))}
    </div>
  );
});
