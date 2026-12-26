// Apex AI tomchisi: shisha shar ichida aurora tutuni. Tayyor rasmi darhol ko'rinadi, ustiga jonli tuval qo'yiladi (ui/dropLive.ts).
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { whenCalm } from '../engine/calm';
import { SMALL_ZOOM } from './dropPaint';
import { mountDrop, popDrop } from './dropLive';

/** Menyudagi tomchi: birinchi ekran tinchigach jonlanadi. */
const DOCK = 62, DOCK_FPS = 30, DOCK_AFTER_MS = 700;

export const DockDrop = memo(function DockDrop() {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let undo: (() => void) | null = null, timer = 0, gone = false;
    const html = document.documentElement;
    const seen = () => !html.dataset.over && !html.dataset.sheet && !html.classList.contains('kb') && !html.classList.contains('is-locked');
    whenCalm(() => {
      if (gone) return;
      timer = window.setTimeout(() => { if (box.current?.getClientRects().length) undo = mountDrop({ el: box.current, size: DOCK, zoom: SMALL_ZOOM, fps: DOCK_FPS, seen }); }, DOCK_AFTER_MS);
    });
    return () => { gone = true; window.clearTimeout(timer); undo?.(); };
  }, []);
  return <span ref={box} className="dropd" aria-hidden="true"><img src="./ui/tomchi-sm.webp?v=2" alt="" width={DOCK} height={DOCK} draggable={false} /></span>;
});

export function LiveDrop({ size, think, beat, level }: { size: number; think: boolean; /** Har javobda oshadi: tomchi bir sakraydi. */ beat: number; /** Ovoz balandligi 0…1. */ level?: () => number }) {
  const box = useRef<HTMLSpanElement>(null), busy = useRef(think), loud = useRef(level);
  busy.current = think;
  loud.current = level;
  useLayoutEffect(() => mountDrop({ el: box.current!, size, zoom: 1, fps: 60, think: () => busy.current, level: () => loud.current?.() ?? 0 }), [size]);
  useEffect(() => { if (beat) popDrop(1); }, [beat]);
  return (
    <span ref={box} className={`dropl ${think ? 'think' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src="./ui/tomchi.webp?v=2" alt="" width={size} height={size} draggable={false} />
    </span>
  );
}
