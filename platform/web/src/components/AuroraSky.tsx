// Kirish sahifasi foni: shimoliy yog'du (aurora), yulduzlar, uchar yulduzlar va qorli tog'lar.
// Faqat kirish ochiq turganda ishlaydi. phase: 'idle' — yashil-binafsha, 'error' — qizil-to'q sariq,
// 'flood' — to'g'ri paroldan keyin hamma rang yorqinlashib, ekranni yorug'lik bosadi.
import { useEffect, useRef } from 'react';
import { uiMotionAllowed } from '../engine/motion';

export type SkyPhase = 'idle' | 'error' | 'flood';

type RGB = [number, number, number];
const PALETTE: Record<SkyPhase, RGB[]> = {
  // ufqdan yuqoriga: pastki yorqin qism, o'rta, tepa
  idle: [[40, 255, 190], [70, 220, 200], [160, 100, 235]],
  error: [[255, 70, 90], [255, 120, 70], [255, 170, 90]],
  flood: [[255, 255, 255], [180, 255, 230], [240, 170, 255]],
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function AuroraSky({ phase }: { phase: SkyPhase }) {
  const auroraRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Yulduzlar: bir marta chiziladi.
  useEffect(() => {
    const c = starsRef.current;
    if (!c) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, c.width, c.height);
      const n = Math.round((innerWidth * innerHeight) / 2600);
      for (let i = 0; i < n; i++) {
        const x = Math.random() * c.width;
        const y = Math.random() * c.height * 0.8;
        const r = (Math.random() < 0.08 ? 1.3 : 0.6) * dpr;
        g.globalAlpha = 0.35 + Math.random() * 0.6;
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    draw();
    addEventListener('resize', draw);
    return () => removeEventListener('resize', draw);
  }, []);

  // Aurora: past o'lchamli kanvasda vertikal «pardalar», CSS blur bilan yumshatiladi.
  useEffect(() => {
    const c = auroraRef.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    const moving = uiMotionAllowed();
    const cur: RGB[] = PALETTE.idle.map((p) => [...p] as RGB);
    let glow = 1;
    let raf = 0;
    let W = 0;
    let H = 0;
    const size = () => {
      W = Math.max(80, Math.round(innerWidth / 4));
      H = Math.max(120, Math.round(innerHeight / 4));
      c.width = W;
      c.height = H;
    };
    size();
    addEventListener('resize', size);
    const t0 = performance.now();

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      const ph = phaseRef.current;
      const target = PALETTE[ph];
      const k = ph === 'flood' ? 0.06 : 0.045;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cur[i][j] = lerp(cur[i][j], target[i][j], k);
      glow = lerp(glow, ph === 'flood' ? 2.6 : ph === 'error' ? 1.25 : 1, 0.05);

      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const horizon = H * 0.78;
      const grad = g.createLinearGradient(0, horizon, 0, 0);
      const [a, b, d] = cur;
      grad.addColorStop(0, `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},0.95)`);
      grad.addColorStop(0.18, `rgba(${b[0] | 0},${b[1] | 0},${b[2] | 0},0.55)`);
      grad.addColorStop(0.5, `rgba(${d[0] | 0},${d[1] | 0},${d[2] | 0},0.35)`);
      grad.addColorStop(1, `rgba(${d[0] | 0},${d[1] | 0},${d[2] | 0},0)`);
      g.fillStyle = grad;
      const flood = ph === 'flood';
      for (let x = 0; x < W; x++) {
        const u = x / W;
        // bir nechta to'lqin — pardalar sekin chayqaladi
        const n =
          Math.sin(u * 9 + t * 0.6) * 0.5 +
          Math.sin(u * 23 - t * 0.9) * 0.3 +
          Math.sin(u * 51 + t * 1.7) * 0.2;
        const ray = Math.max(0, n * 0.5 + 0.5);
        const top = horizon - H * (0.3 + 0.5 * ray) * Math.min(1.5, glow);
        g.globalAlpha = Math.min(1, (0.25 + ray * 0.75) * glow * 0.8);
        if (flood) {
          const hue = (u * 360 + t * 90) % 360;
          const fg = g.createLinearGradient(0, horizon, 0, 0);
          fg.addColorStop(0, `hsla(${hue},100%,85%,1)`);
          fg.addColorStop(0.5, `hsla(${(hue + 40) % 360},100%,70%,.6)`);
          fg.addColorStop(1, `hsla(${hue},100%,70%,0)`);
          g.fillStyle = fg;
          g.fillRect(x, 0, 1, horizon + H * 0.1);
          g.fillStyle = grad;
        }
        g.fillRect(x, top, 1, horizon - top + H * 0.06);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      if (moving) raf = requestAnimationFrame(frame);
    };
    // Harakat o'chirilgan bo'lsa ham phase o'zgarganda bitta kadr chizamiz.
    raf = requestAnimationFrame(frame);
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && moving) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', size);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return (
    <div className={`aur-sky is-${phase}`} aria-hidden="true">
      <canvas ref={starsRef} className="aur-stars" />
      <canvas ref={auroraRef} className="aur-aurora" />
      <span className="aur-shoot s1" />
      <span className="aur-shoot s2" />
      <svg className="aur-mtn" viewBox="0 0 1000 260" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="aurSnow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#eef2f7" />
            <stop offset=".55" stopColor="#9aa4b4" />
            <stop offset="1" stopColor="#3d4554" />
          </linearGradient>
          <linearGradient id="aurShade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7d8798" />
            <stop offset="1" stopColor="#252b36" />
          </linearGradient>
        </defs>
        <path fill="url(#aurShade)" opacity=".85" d="M0 150 L70 110 L130 140 L210 80 L290 135 L360 100 L430 150 L520 95 L600 140 L690 85 L770 130 L850 90 L930 135 L1000 105 V260 H0Z" />
        <path fill="url(#aurSnow)" d="M0 200 L60 170 L120 190 L190 120 L240 160 L300 140 L380 205 L450 175 L520 110 L560 150 L610 135 L680 200 L760 160 L820 100 L870 150 L940 130 L1000 170 V260 H0Z" />
        <path fill="#2a313d" opacity=".55" d="M190 120 L215 175 L200 215 L240 160Z M520 110 L540 170 L525 210 L560 150Z M820 100 L840 160 L828 205 L870 150Z" />
      </svg>
      <div className="aur-flash" />
    </div>
  );
}
