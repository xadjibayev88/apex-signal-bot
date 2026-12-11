// Tortib yangilash — namunaviy video 1:1 (egasi 2026-12-11): sahifa tepasidan pushti mushuk panjasi tushib,
// sahifani matodek bosadi (burmalar paydo bo'ladi), qo'yib yuborilganda panja yuqoriga qochadi va sahifa
// prujinadek joyiga qaytadi. Faqat sensorli ekranda va sahifa eng tepada bo'lganda.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';
import { resist } from './PullToRefresh';
import './paw-pull.css';

const THRESHOLD = 74;

function Paw() {
  return (
    <svg className="paw-svg" viewBox="0 0 120 260" aria-hidden="true">
      <defs>
        <linearGradient id="pawArm" x1="0" x2="1">
          <stop offset="0" stopColor="#E98C9E" />
          <stop offset=".35" stopColor="#FFC3CF" />
          <stop offset=".6" stopColor="#FFB0C0" />
          <stop offset="1" stopColor="#D9768A" />
        </linearGradient>
        <radialGradient id="pawTip" cx=".42" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFD6DE" />
          <stop offset=".55" stopColor="#F7A2B4" />
          <stop offset="1" stopColor="#D06A80" />
        </radialGradient>
        <radialGradient id="pawBean" cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#FFC9D4" />
          <stop offset="1" stopColor="#E4879A" />
        </radialGradient>
      </defs>
      <path d="M28 0 H92 V170 C92 186 86 196 80 202 L40 202 C34 196 28 186 28 170 Z" fill="url(#pawArm)" />
      <ellipse cx="60" cy="206" rx="40" ry="34" fill="url(#pawTip)" />
      <ellipse cx="34" cy="232" rx="12" ry="11" fill="url(#pawBean)" />
      <ellipse cx="52" cy="240" rx="12" ry="11" fill="url(#pawBean)" />
      <ellipse cx="71" cy="240" rx="12" ry="11" fill="url(#pawBean)" />
      <ellipse cx="88" cy="231" rx="11" ry="10" fill="url(#pawBean)" />
      <path d="M40 186 C46 180 54 178 62 179" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" fill="none" />
      <rect x="40" y="10" width="9" height="150" rx="4.5" fill="#fff" opacity=".28" />
    </svg>
  );
}

/** Panja bosgan joydan tarqaladigan mato burmalari. */
function Folds() {
  const lines = [-62, -40, -22, -8, 8, 22, 40, 62];
  return (
    <svg className="paw-folds" viewBox="-200 0 400 220" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {lines.map((a, i) => {
        const r = (a * Math.PI) / 180;
        const len = 90 + (i % 3) * 24;
        const x = Math.sin(r) * len;
        const y = 24 + Math.cos(r) * len * 0.75;
        const c = Math.sin(r) * len * 0.45 + (a > 0 ? -18 : 18);
        return (
          <g key={a}>
            <path d={`M${Math.sin(r) * 34} 30 Q ${c} ${y * 0.5} ${x} ${y}`} stroke="rgba(40,30,50,.07)" strokeWidth="9" fill="none" strokeLinecap="round" />
            <path d={`M${Math.sin(r) * 34 + 3} 30 Q ${c + 3} ${y * 0.5} ${x + 4} ${y}`} stroke="rgba(255,255,255,.7)" strokeWidth="4" fill="none" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}

export function PawPull({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [pull, setPull] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'pull' | 'press' | 'up'>('idle');
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    if (!('ontouchstart' in window) || !motionAllowed()) return;
    const html = document.documentElement;
    const set = (p: number) => {
      pullRef.current = p;
      setPull(p);
      html.style.setProperty('--paw', `${p}px`);
    };
    const onStart = (e: TouchEvent) => {
      if (busy.current || window.scrollY > 0 || e.touches.length !== 1) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('.modal-back, .sheet, .sd, nav.arail, input, textarea, [data-no-ptr], .swc')) return;
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (dy <= 0 || window.scrollY > 0 || dx > dy) {
        if (pullRef.current) { set(0); setPhase('idle'); html.classList.remove('paw-on'); }
        start.current = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      if (!html.classList.contains('paw-on')) html.classList.add('paw-on');
      set(resist(dy));
      setPhase('pull');
    };
    const onEnd = async () => {
      if (!start.current) return;
      start.current = null;
      const p = pullRef.current;
      html.style.setProperty('--paw-from', `${p * 0.55}px`);
      if (p < THRESHOLD) {
        html.classList.remove('paw-on');
        html.classList.add('paw-back');
        set(0);
        setPhase('idle');
        window.setTimeout(() => html.classList.remove('paw-back'), 650);
        return;
      }
      busy.current = true;
      setPhase('press');
      if (navigator.vibrate) navigator.vibrate(12);
      const work = onRefresh().catch(() => undefined);
      await new Promise((r) => setTimeout(r, 380));
      setPhase('up');
      html.classList.remove('paw-on');
      html.classList.add('paw-back');
      set(0);
      await Promise.all([work, new Promise((r) => setTimeout(r, 650))]);
      html.classList.remove('paw-back');
      setPhase('idle');
      busy.current = false;
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      html.classList.remove('paw-on', 'paw-back');
    };
  }, [onRefresh]);

  if (phase === 'idle' && pull === 0) return null;
  const k = Math.min(1, pull / THRESHOLD);
  return (
    <div className={`paw paw-${phase}`} style={{ '--k': k, '--p': `${pull}px` } as CSSProperties} aria-hidden="true">
      <Folds />
      <div className="paw-arm"><Paw /></div>
    </div>
  );
}
