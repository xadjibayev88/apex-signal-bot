// Ilova orqa foni: har bo'limda o'z 3D to'plami. Shakllar sekin suzadi (faqat transform) va sahifa surilganda
// turli tezlikda ko'chadi (scroll-timeline — JS'siz; qo'llanmasa shunchaki suzadi). Bosishni to'smaydi.
import { memo, type CSSProperties } from 'react';
import { Art3D, type ArtKind } from './Art3D';

/** x — markaz (%), y — markaz (vh), s — o'lcham (px), d — chuqurlik (1 yaqin … 3 uzoq). */
type Item = { k: ArtKind; x: number; y: number; s: number; d: 1 | 2 | 3 };
// Joylashuv: yuqoridagisi — bo'sh joyda; qolganlari chetlarda, sarlavhalar (chap tomonda) ostiga kirmaydi.
const SETS: Record<string, Item[]> = {
  signals: [{ k: 'candles', x: 80, y: 20, s: 158, d: 1 }, { k: 'gem', x: 99, y: 67, s: 124, d: 2 }, { k: 'coin', x: -4, y: 47, s: 106, d: 2 }, { k: 'bolt', x: 84, y: 91, s: 92, d: 3 }],
  stats: [{ k: 'orbit', x: 88, y: 5, s: 92, d: 3 }, { k: 'donut', x: -4, y: 56, s: 118, d: 2 }, { k: 'gem', x: 101, y: 64, s: 124, d: 2 }, { k: 'candles', x: 82, y: 90, s: 104, d: 3 }],
  wallet: [{ k: 'stack', x: 101, y: 42, s: 118, d: 2 }, { k: 'dial', x: -4, y: 60, s: 112, d: 2 }, { k: 'arrow', x: 98, y: 80, s: 108, d: 2 }],
  profile: [{ k: 'orbit', x: 86, y: 33, s: 104, d: 2 }, { k: 'dial', x: 100, y: 56, s: 124, d: 2 }, { k: 'stack', x: -4, y: 52, s: 104, d: 2 }, { k: 'coin', x: 82, y: 90, s: 92, d: 3 }],
  market: [{ k: 'candles', x: 88, y: 47, s: 96, d: 2 }, { k: 'donut', x: -4, y: 66, s: 112, d: 2 }, { k: 'arrow', x: 100, y: 82, s: 112, d: 2 }],
  wizard: [{ k: 'dial', x: 88, y: 60, s: 150, d: 2 }, { k: 'gem', x: 8, y: 72, s: 128, d: 2 }, { k: 'stack', x: 60, y: 82, s: 104, d: 3 }],
  login: [{ k: 'candles', x: 82, y: 23, s: 116, d: 2 }, { k: 'gem', x: 13, y: 27, s: 104, d: 2 }, { k: 'coin', x: 52, y: 14, s: 74, d: 3 }],
  ai: [{ k: 'orbit', x: 10, y: 17, s: 104, d: 2 }, { k: 'bolt', x: 91, y: 24, s: 100, d: 2 }, { k: 'gem', x: 88, y: 84, s: 96, d: 3 }, { k: 'coin', x: 8, y: 83, s: 84, d: 3 }],
};

export const Scene3D = memo(function Scene3D({ tab }: { tab: string }) {
  return (
    <div className="s3d" aria-hidden="true">
      {(SETS[tab] ?? SETS.signals).map((o, i) => (
        <span key={`${tab}-${o.k}`} className={`s3d-i d${o.d}`} style={{ '--x': `${o.x}%`, '--y': `${o.y}svh`, '--s': `${o.s}px`, '--n': i } as CSSProperties}>
          <Art3D kind={o.k} size={o.s} delay={i * 350} />
        </span>
      ))}
    </div>
  );
});
