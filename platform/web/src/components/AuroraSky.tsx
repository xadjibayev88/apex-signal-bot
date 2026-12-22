// Kirish va PIN foni — «Royal Violet» (egasi 2026-12-19): qora yulduzli osmon, tepada ulkan sayyoraning
// binafsha yog'duli cheti. Hammasi BIR MARTA canvas'ga chiziladi; harakat faqat CSS opacity/transform
// (yog'du sekin «nafas oladi», chiziqlar chetdan uchadi) — shuning uchun qotmaydi.
// phase: 'idle' — binafsha, 'error' — qizg'ish, 'flood' — to'g'ri PIN/parol: yog'du ekranni yoritadi.
import { type CSSProperties, useEffect, useRef } from 'react';
import './zap-sky.css';
import { currentSkin } from '../engine/theme';
import { Scene3D } from '../nx/Scene3D';

export type SkyPhase = 'idle' | 'error' | 'flood';

function paint(stars: HTMLCanvasElement, rim: HTMLCanvasElement) {
  const light = currentSkin() === 'light'; // yorug' ko'rinish: yulduzsiz, marvarid sayyora
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = innerWidth, H = innerHeight;
  for (const c of [stars, rim]) { c.width = W * dpr; c.height = H * dpr; }
  const s = stars.getContext('2d')!;
  const n = light ? 0 : Math.round((W * H) / 1900);
  for (let i = 0; i < n; i++) {
    const big = Math.random() < 0.06;
    s.globalAlpha = big ? 0.9 : 0.25 + Math.random() * 0.5;
    s.fillStyle = '#fff';
    s.beginPath();
    s.arc(Math.random() * W * dpr, Math.random() * H * dpr, (big ? 1.2 : 0.55) * dpr, 0, Math.PI * 2);
    s.fill();
  }
  // Sayyora: ekran kengligidan katta doira, markazi tepadan tashqarida; faqat cheti yorug'.
  const g = rim.getContext('2d')!;
  g.scale(dpr, dpr);
  const R = Math.max(W * 1.25, 620), cx = W / 2, cy = -R + Math.min(H * 0.2, 170);
  g.fillStyle = light ? '#F9F9FF' : '#000';
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  for (const [w, a, col] of (light
    ? [[90, 0.12, '117,87,246'], [46, 0.2, '96,120,255'], [20, 0.34, '150,120,255'], [6, 0.8, '122,98,255']]
    : [[90, 0.18, '147,18,255'], [46, 0.32, '160,32,255'], [20, 0.55, '200,90,255'], [6, 0.95, '240,200,255']]) as [number, number, string][]) {
    const gr = g.createRadialGradient(cx, cy, R - 2, cx, cy, R + w);
    gr.addColorStop(0, `rgba(${col},${a})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, R + w, 0, Math.PI * 2); g.arc(cx, cy, R - 2, 0, Math.PI * 2, true); g.fill();
  }
  // Ichki chetdan magenta nur
  const inner = g.createRadialGradient(cx, cy, R - 70, cx, cy, R);
  inner.addColorStop(0, light ? 'rgba(56,190,246,0)' : 'rgba(255,47,208,0)');
  inner.addColorStop(1, light ? 'rgba(90,170,255,.2)' : 'rgba(255,47,208,.28)');
  g.fillStyle = inner;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
}

export function AuroraSky({ phase }: { phase: SkyPhase }) {
  const stars = useRef<HTMLCanvasElement>(null);
  const rim = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const a = stars.current, b = rim.current;
    if (!a || !b) return;
    paint(a, b);
    let t = 0;
    const re = () => { clearTimeout(t); t = window.setTimeout(() => paint(a, b), 200); };
    addEventListener('resize', re);
    return () => { removeEventListener('resize', re); clearTimeout(t); };
  }, []);
  return (
    <div className={`zap-sky is-${phase}`} aria-hidden="true">
      <canvas ref={stars} className="zap-stars" />
      <canvas ref={rim} className="zap-rim" />
      <span className="zap-streak k1" /><span className="zap-streak k2" /><span className="zap-streak k3" />
      <Scene3D tab="login" />
      <span className="zap-flood" />
      <span className="zfx-motes">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--m': i } as CSSProperties} />)}</span>
    </div>
  );
}
