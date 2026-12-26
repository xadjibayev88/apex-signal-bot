// Jonli 3D shakl: buqa (Long, kirish), ayiq (Short, zararli davr), raketa (ro'yxatdan o'tish), tanga (Balans), qalqon, shamlar va boshqalar.
// Dvigatel (ui/beast.ts) birinchi ekran tinchigach yuklanadi;
// u kelmaguncha, WebGL yo'q bo'lsa yoki «kam harakat» yoqilgan bo'lsa — o'sha holatdagi tayyor rasm turadi.
import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { whenCalm } from '../engine/calm';
import { reducedMotion } from '../engine/reduce-motion';
import type { LiveKind } from '../ui/beastPaint';
import { useSkin } from './useSkin';

type Engine = typeof import('../ui/beast');
let engine: Engine | null = null;
let coming: Promise<Engine> | null = null;
const load = (): Promise<Engine> => (coming ??= import('../ui/beast').then(async (m) => { await m.warm(); engine = m; return m; }).catch((e: unknown) => { coming = null; throw e; }));

/** Trafik tejash yoqilgan telefonda oldindan emas, shakl chiqqanda yuklanadi. */
const saver = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
whenCalm(() => { if (!reducedMotion() && !saver()) void load().catch(() => undefined); });

/** `run` — yugurib ketadi (masalan, kirish muvaffaqiyatli bo'lganda), `stamp` — tanga yuzidagi logotip («belgi|rasm»), `children` — jonli shakl kelguncha turadigan ko'rinish. */
export const Beast = memo(function Beast({ kind, size, className = '', style, run = false, stamp, children }: { kind: LiveKind; size: number; className?: string; style?: CSSProperties; run?: boolean; stamp?: string; children?: ReactNode }) {
  const host = useRef<HTMLSpanElement>(null);
  const skin = useSkin();
  // Dvigatel tayyor bo'lsa rasm bir lahza ham ko'rinmaydi: shakl ekranga o'zi kirib keladi
  const [enter] = useState(() => !reducedMotion() && !!engine?.ready(kind));
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || reducedMotion()) return;
    if (enter && engine?.ready(kind)) return engine.show(el, kind, true, stamp);
    let gone = false;
    let off = () => {};
    // Hali ochilmagan sahifadagi shakl sahifa ochilganda o'zi kirib keladi, ko'rinib turgani esa joyida jonlanadi
    const start = () => { void load().then((m) => { if (!gone) off = m.show(el, kind, !!el.closest('[hidden]'), stamp); }).catch(() => undefined); };
    whenCalm(() => {
      if (gone) return;
      if (!saver()) { start(); return; }
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); start(); } });
      io.observe(el);
      off = () => io.disconnect();
    });
    return () => { gone = true; off(); };
  }, [kind, enter, stamp]);
  return (
    <span ref={host} className={`art beast art-${kind} ${className} ${enter ? 'live in' : ''}`} style={{ '--s': `${size}px`, ...style } as CSSProperties} data-run={run ? '' : undefined} aria-hidden="true">
      <img src={`./ui/art/${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`} alt="" decoding="async" draggable={false} />
      {children}
    </span>
  );
});
