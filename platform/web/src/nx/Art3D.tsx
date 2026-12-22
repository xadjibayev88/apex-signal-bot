// 3D shakllar (o'zimiz render qilganmiz): har biri uzluksiz aylanadigan AVIF halqa. Avval 3–10 KB'lik harakatsiz rasm
// chiqadi, halqa bo'sh paytda yuklanib o'rniga tushadi. Harakat kamaytirilgan, yengil rejim yoki trafik tejashda — harakatsiz.
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { SKIN_EVENT, currentSkin, type Skin } from '../engine/theme';

export type ArtKind = 'gem' | 'candles' | 'orbit' | 'dial' | 'arrow' | 'coin' | 'donut' | 'stack' | 'bolt';
const loaded = new Set<string>();

const still = () => {
  const h = document.documentElement;
  const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  return h.dataset.motion === 'reduce' || h.classList.contains('lite') || !!saver;
};

export function useSkin(): Skin {
  const [s, set] = useState<Skin>(currentSkin);
  useEffect(() => {
    const on = () => set(currentSkin());
    window.addEventListener(SKIN_EVENT, on);
    return () => window.removeEventListener(SKIN_EVENT, on);
  }, []);
  return s;
}

export const Art3D = memo(function Art3D({ kind, size, delay = 0, className, style }: { kind: ArtKind; size: number; delay?: number; className?: string; style?: CSSProperties }) {
  const skin = useSkin();
  const loop = `./3d/${kind}-${skin}.avif`;
  const [ready, setReady] = useState<string | null>(loaded.has(loop) && !still() ? loop : null);
  useEffect(() => {
    if (still()) return setReady(null);
    if (loaded.has(loop)) return setReady(loop);
    let off = false;
    const t = window.setTimeout(() => {
      const im = new Image();
      im.onload = () => { loaded.add(loop); if (!off) setReady(loop); };
      im.src = loop; // AVIF qo'llanmasa onload chaqirilmaydi — harakatsiz rasm qoladi
    }, 500 + delay);
    return () => { off = true; clearTimeout(t); };
  }, [loop, delay]);
  return <img className={className} style={style} src={ready === loop ? loop : `./3d/${kind}-${skin}-still.webp`} alt="" aria-hidden="true" width={size} height={size} draggable={false} />;
});
