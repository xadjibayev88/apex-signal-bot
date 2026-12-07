// Motion qatlami. G'oyalar va tuzilish ikki kutubxonadan olingan, oddiy React + CSS ga ko'chirilgan
// (Tailwind va motion paketisiz, Telegram webview uchun yengil):
//  - Magic UI (MIT, (c) Magic UI): NumberTicker, BorderBeam, BlurFade, ShimmerButton, MagicCard.
//  - React Bits (MIT + Commons Clause, (c) David Haz): ClickSpark, SpotlightCard, ShinyText.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { uiMotionAllowed } from '../../engine/motion';
import './fx.css';

const PALETTE = ['#2ED3CE', '#8BD45B', '#E2361A', '#5E2A5C', '#C0EBFB'];

function fxOn(): boolean {
  return uiMotionAllowed() && !document.documentElement.classList.contains('lite');
}

/** NumberTicker (Magic UI): ko'ringanda 0 dan qiymatgacha prujina bilan sanaydi; qiymat o'zgarsa undan davom etadi. */
export function NumberTicker({ value, decimals = 0, prefix = '', suffix = '', signed = false }: {
  value: number; decimals?: number; prefix?: string; suffix?: string; signed?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const cur = useRef(0);
  const started = useRef(false);
  const fmt = (n: number) => {
    const s = Math.abs(n).toFixed(decimals);
    const sg = n < 0 && Number(s) !== 0 ? '−' : signed && Number(s) > 0 ? '+' : '';
    return `${prefix}${sg}${s}${suffix}`;
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const run = () => {
      started.current = true;
      if (!fxOn()) {
        cur.current = value;
        el.textContent = fmt(value);
        return;
      }
      // kritik so'nish bilan prujina (damping 60, stiffness 100 ga yaqin)
      let x = cur.current;
      let v = 0;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const a = 100 * (value - x) - 20 * v;
        v += a * dt;
        x += v * dt;
        cur.current = x;
        el.textContent = fmt(x);
        if (Math.abs(value - x) > 0.5 * 10 ** -decimals || Math.abs(v) > 0.01) raf = requestAnimationFrame(step);
        else {
          cur.current = value;
          el.textContent = fmt(value);
        }
      };
      raf = requestAnimationFrame(step);
    };
    if (started.current) {
      run();
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        io.disconnect();
        run();
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals]);
  return <span ref={ref} className="fx-ticker">{fmt(started.current ? cur.current : 0)}</span>;
}

/** BorderBeam (Magic UI): kartaning chegarasi bo'ylab aylanib yuradigan nur. Ota element position:relative bo'lsin. */
export function BorderBeam({ duration = 6, from = '#2ED3CE', to = '#8BD45B', width = 2, delay = 0 }: {
  duration?: number; from?: string; to?: string; width?: number; delay?: number;
}) {
  return (
    <span
      className="fx-beam"
      aria-hidden="true"
      style={{ '--fx-beam-d': `${duration}s`, '--fx-beam-from': from, '--fx-beam-to': to, '--fx-beam-w': `${width}px`, '--fx-beam-delay': `${-delay}s` } as CSSProperties}
    />
  );
}

/** ShinyText (React Bits): matn ustidan yaltiroq nur o'tadi. */
export function ShinyText({ children, speed = 3 }: { children: ReactNode; speed?: number }) {
  return <span className="fx-shiny" style={{ '--fx-shiny-s': `${speed}s` } as CSSProperties}>{children}</span>;
}

/** Fon: palitradagi rangli dog'lar sekin suzadi (aurora). */
function Aurora() {
  return (
    <div className="fx-aurora" aria-hidden="true">
      <i /><i /><i /><i />
    </div>
  );
}

type Spark = { x: number; y: number; t0: number; color: string; n: number };

/**
 * ClickSpark (React Bits) + SpotlightCard / MagicCard: har bosishda uchqun sachraydi,
 * kartalarda barmoq turgan joydan yorug'lik dog'i chiqadi. Bitta global qatlam, ekranlarni o'zgartirmaydi.
 */
export function FxLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const sparks: Spark[] = [];
    let raf = 0;
    let ci = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const LIFE = 520;
    const draw = (now: number) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (let k = sparks.length - 1; k >= 0; k--) {
        const s = sparks[k];
        const p = (now - s.t0) / LIFE;
        if (p >= 1) {
          sparks.splice(k, 1);
          continue;
        }
        const e = 1 - Math.pow(1 - p, 3);
        const r1 = 6 + 26 * e;
        const len = 9 * (1 - p);
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < s.n; i++) {
          const a = (Math.PI * 2 * i) / s.n + 0.3;
          const cx = Math.cos(a);
          const sy = Math.sin(a);
          ctx.moveTo(s.x + cx * r1, s.y + sy * r1);
          ctx.lineTo(s.x + cx * (r1 + len), s.y + sy * (r1 + len));
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      raf = sparks.length ? requestAnimationFrame(draw) : 0;
    };
    const SPOT = '.panel, .plan-card, .btn, .seg button, .sig-upsell, .super, .setting, .stat';
    const spot = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(SPOT) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
      return el;
    };
    const down = (e: PointerEvent) => {
      if (!fxOn()) return;
      const el = spot(e);
      if (el) {
        el.classList.remove('fx-lit');
        void el.offsetWidth;
        el.classList.add('fx-lit');
        window.setTimeout(() => el.classList.remove('fx-lit'), 700);
      }
      const t = e.target as Element | null;
      if (!t?.closest?.('button, a, [role="radio"], [role="tab"], input[type="checkbox"], label, .panel')) return;
      if (sparks.length > 12) sparks.shift();
      sparks.push({ x: e.clientX, y: e.clientY, t0: performance.now(), color: PALETTE[ci++ % 3], n: 8 });
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && fxOn()) spot(e);
    };
    addEventListener('pointerdown', down, { passive: true });
    addEventListener('pointermove', move, { passive: true });
    addEventListener('resize', size);
    return () => {
      removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('resize', size);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <>
      <Aurora />
      <canvas ref={canvas} className="fx-sparks" aria-hidden="true" />
    </>
  );
}
