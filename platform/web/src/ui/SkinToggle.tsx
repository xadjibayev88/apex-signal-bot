// Kun va tun tugmasi (egasi 2026-12-26: «ikkinchi videodagidek rejim tugmasini qo'y»). Shisha naycha ichidagi linza bosilganda yoki
// barmoq bilan surilganda yuradi, quyosh tutilib oyga aylanadi; sahifa yorug'ligi ham shu tugmaga yig'iladi (engine/theme.ts).
// Chizuvchisi — ui/skinDial.ts. WebGL bo'lmasa oddiy ko'rinishi (ostidagi belgilar) ishlayveradi.
import { memo, useEffect, useRef, useState } from 'react';
import { Ic } from '../components/Icons';
import { reducedMotion } from '../engine/reduce-motion';
import { haptic } from '../engine/tgui';
import { SKIN_MS, currentSkin, revealTheme, warmSkins } from '../engine/theme';
import { clamp } from '../engine/life';
import { useSkin } from '../nx/useSkin';
import { DIAL, SkinDial, TRAVEL } from './skinDial';
import { wallSrc } from './Wall';

const DRAG_PX = 6;
const MAX_DPR = 3;
const MIN_MS = 420;
const MAX_LOSSES = 3;
/** Fon rasmi ekrandan shuncha keng (ui/base.css `.wall { inset: -7% }`). */
const SPILL = 0.07;
/** Kunga qaytishda quyosh tezroq «yonadi», yorug'lik esa shundan keyin yoyiladi. */
const dawn = (u: number): number => 0.8 * Math.sin((u * Math.PI) / 2) + 0.2 * u;

const picture = (src: string): Promise<HTMLImageElement> => { const i = new Image(); i.src = src; return i.decode().then(() => i); };

/** Tugmaning harakati: holat (0 — kun, 1 — tun), bosilish va cho'zilish. Tinch turganda hech narsa chizilmaydi. */
class Mover {
  k = currentSkin() === 'dark' ? 1 : 0;
  private run: { from: number; to: number; at: number; ms: number } | null = null;
  private press = 0;
  private hold = 0;
  private stretch = 0;
  private raf = 0;
  private last = 0;

  constructor(private host: HTMLElement, private dial: SkinDial) {}

  go(to: number): void {
    this.run = { from: this.k, to, at: performance.now(), ms: Math.max(MIN_MS, SKIN_MS * Math.abs(to - this.k)) };
    this.wake();
  }
  set(k: number): void { this.run = null; this.k = k; this.wake(); }
  grip(on: boolean): void { this.hold = on ? 1 : 0; this.wake(); }
  get moving(): boolean { return this.run !== null; }
  wake = (): void => { if (this.raf) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); };
  stop(): void { cancelAnimationFrame(this.raf); }

  private frame = (now: number): void => {
    this.raf = 0;
    const dt = clamp((now - this.last) / 1000, 0.001, 0.05), was = this.k;
    this.last = now;
    if (this.run) {
      const { from, to, at, ms } = this.run, u = clamp((now - at) / ms, 0, 1);
      this.k = from + (to - from) * (to ? u : dawn(u));
      if (was < 0.5 !== this.k < 0.5) haptic('select');
      if (u >= 1) this.run = null;
    }
    this.press += (this.hold - this.press) * Math.min(1, dt * 16);
    this.stretch += (clamp((Math.abs(this.k - was) / dt) * 0.1, 0, 0.13) - this.stretch) * Math.min(1, dt * 14);
    this.paint();
    if (this.run || this.stretch > 0.003 || Math.abs(this.hold - this.press) > 0.004) this.raf = requestAnimationFrame(this.frame);
  };

  private paint(): void {
    const r = this.host.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, full = 1 + SPILL * 2;
    this.dial.draw(this.k, this.press, this.stretch, Math.min(MAX_DPR, window.devicePixelRatio || 1), [((r.left + r.width / 2) / W + SPILL) / full, 1 - ((r.top + r.height / 2) / H + SPILL) / full, 1 / W / full, 1 / H / full]);
  }
}

export const SkinToggle = memo(function SkinToggle() {
  const dark = useSkin() === 'dark';
  const btn = useRef<HTMLButtonElement>(null), cv = useRef<HTMLCanvasElement>(null), mover = useRef<Mover | null>(null);
  const drag = useRef<{ x: number; k: number; id: number; on: boolean } | null>(null);
  const swallow = useRef(false), busy = useRef(false);
  const [live, setLive] = useState(false);
  const [round, setRound] = useState(0); // video karta tuvalni tortib olsa, yangisi quriladi

  useEffect(() => {
    const host = btn.current, canvas = cv.current;
    if (!host || !canvas || document.documentElement.classList.contains('lite')) return;
    let dial: SkinDial | null = null, dead = false, asked = false;
    const lost = (e: Event) => { e.preventDefault(); if (dead) return; setLive(false); if (round < MAX_LOSSES) window.setTimeout(() => { if (!dead) setRound(round + 1); }, 500); };
    const build = async () => {
      asked = true;
      const [day, night] = await Promise.all([picture(wallSrc('light')), picture(wallSrc('dark'))]);
      if (dead) return;
      dial = new SkinDial(canvas);
      dial.walls(day, night);
      mover.current = new Mover(host, dial);
      mover.current.wake();
      setLive(true);
      void warmSkins();
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      if (!asked) void build().catch(() => undefined); else mover.current?.wake();
    });
    const moved = () => { if (mover.current && !mover.current.moving && host.offsetParent) mover.current.wake(); }; // orqadagi fon surildi
    io.observe(host);
    canvas.addEventListener('webglcontextlost', lost);
    window.addEventListener('scroll', moved, { passive: true });
    window.addEventListener('resize', moved);
    return () => {
      dead = true;
      io.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      window.removeEventListener('scroll', moved);
      window.removeEventListener('resize', moved);
      mover.current?.stop();
      mover.current = null;
      dial?.free();
    };
  }, [round]);
  // Rejim boshqa joydan almashdi (telefon sozlamasi): tugma ham o'z joyiga yuradi
  useEffect(() => { const m = mover.current; if (m && !busy.current && Math.round(m.k) !== (dark ? 1 : 0)) m.go(dark ? 1 : 0); }, [dark]);

  /** `glided` — barmoq bilan surib kelindi: yorug'lik kutmasdan o'zgaradi. */
  const flip = async (night: boolean, glided = false) => {
    const host = btn.current, m = mover.current;
    if (!host || busy.current) return;
    const r = host.getBoundingClientRect(), to = night ? 1 : 0;
    busy.current = true;
    host.style.setProperty('view-transition-name', 'rejim');
    await revealTheme(night ? 'dark' : 'light', { x: r.left + r.width / 2, y: r.top + r.height / 2 }, { start: () => (reducedMotion() ? m?.set(to) : m?.go(to)), delay: glided ? 0 : undefined });
    host.style.removeProperty('view-transition-name');
    busy.current = false;
  };

  const down = (e: React.PointerEvent) => {
    if (busy.current || !mover.current || !e.isPrimary) return;
    drag.current = { x: e.clientX, k: mover.current.k, id: e.pointerId, on: false };
    mover.current.grip(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, m = mover.current;
    if (!d || !m || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < DRAG_PX) return;
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    m.set(clamp(d.k + dx / (TRAVEL * 2), 0, 1));
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current, m = mover.current;
    drag.current = null;
    m?.grip(false);
    if (!d?.on || !m) return;
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 60);
    const night = m.k > 0.5;
    if (e.type === 'pointercancel' || night === dark) m.go(dark ? 1 : 0); else void flip(night, true);
  };

  return (
    <button
      ref={btn} type="button" role="switch" aria-checked={dark} aria-label="Tungi rejim" className={`rj ${live ? 'live' : ''}`}
      style={{ width: DIAL.w, height: DIAL.h }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={() => { if (swallow.current) return; haptic('medium'); void flip(!dark); }}
    >
      <span className="rj-oddiy" aria-hidden="true"><i /><Ic name="sun" size={26} /><Ic name="moon" size={24} /></span>
      <canvas key={round} ref={cv} aria-hidden="true" style={{ width: DIAL.w + DIAL.pad * 2, height: DIAL.h + DIAL.pad * 2, left: -DIAL.pad, top: -DIAL.pad }} />
    </button>
  );
});
