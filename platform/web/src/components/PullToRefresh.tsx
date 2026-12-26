// Pull to Refresh: shisha kapsula — belgi atrofidagi halqa tortilgan sari to'ladi, yangilanayotganda aylanadi,
// natija (yangilandi yoki aloqa yo'q) o'sha kapsulaning o'zida ko'rsatiladi. Ko'rinishi: nx/refresh.css.
// Faqat sensorli ekranda va sahifa eng tepada bo'lganda ishlaydi; brauzerning o'z «tortib yangilash»i o'chiriladi.
import { useEffect, useRef, useState } from 'react';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';

const THRESHOLD = 72; // shuncha tortilsa — yangilanadi
const MAX = 120;
const REST = 72; // yangilanayotganda va natijada kapsula shu balandlikda turadi

type Phase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'done' | 'failed';

/** Tortish masofasiga qarshilik (rubber-band): uzoqqa tortgan sari sekinlashadi. */
export function resist(dy: number): number {
  if (dy <= 0) return 0;
  return Math.min(MAX, MAX * (1 - Math.exp(-dy / 160)));
}

const R = 20;
const LEN = 2 * Math.PI * R;

/** Belgi atrofidagi halqa: tortilgan sari to'ladi, yangilanayotganda aylanadi, oxirida natija belgisi chiqadi. */
function Dial({ progress, phase }: { progress: number; phase: Phase }) {
  const p = Math.max(0, Math.min(1, progress));
  const arc = phase === 'refreshing' ? 0.28 : phase === 'done' || phase === 'failed' ? 1 : p;
  return (
    <span className="pr-dial" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="pr-ring">
        <defs>
          <linearGradient id="pr-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#16D6B0" />
            <stop offset=".5" stopColor="#35A6FF" />
            <stop offset="1" stopColor="#7557F6" />
          </linearGradient>
        </defs>
        <circle cx="22" cy="22" r={R} className="pr-track" />
        <circle cx="22" cy="22" r={R} className="pr-arc" stroke="url(#pr-g)" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - arc)} opacity={arc > 0.02 ? 1 : 0} />
      </svg>
      <span className="pr-logo"><img src="./apex-mark.svg?v=5" alt="" width={34} height={34} draggable={false} /></span>
      <svg viewBox="0 0 24 24" className="pr-mark">{phase === 'failed' ? <path d="M12 6.5v7M12 17.4v.1" /> : <path d="M6.5 12.6l3.7 3.7 7.4-8" />}</svg>
    </span>
  );
}

const LABEL: Record<Phase, string> = {
  idle: 'Yangilash uchun torting',
  pulling: 'Yangilash uchun torting',
  armed: 'Qo‘yib yuboring',
  refreshing: 'Yangilanmoqda',
  done: 'Yangilandi',
  failed: 'Internet bilan aloqa yo\'q',
};

export function PullToRefresh({ onRefresh, disabled = false }: { onRefresh: () => Promise<boolean>; disabled?: boolean }) {
  const [pull, setPull] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);
  const busy = useRef(false);
  const armed = useRef(false);

  useEffect(() => {
    if (disabled || !('ontouchstart' in window)) return;
    const html = document.documentElement;
    html.classList.add('ptr-on'); // brauzerning o'z overscroll-yangilashini o'chiradi
    const onStart = (e: TouchEvent) => {
      if (busy.current || window.scrollY > 0 || e.touches.length !== 1) return;
      if (html.dataset.over || html.dataset.sheet) return; // ustida oyna ochiq
      const target = e.target as HTMLElement | null;
      if (target?.closest('.modal-back, .sheet, .bottombar, input, textarea, [data-no-ptr]')) return;
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (dy <= 0 || window.scrollY > 0 || dx > dy) {
        if (pullRef.current) {
          pullRef.current = 0;
          setPull(0);
          setPhase('idle');
        }
        if (dy <= 0 || dx > dy) start.current = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      const p = resist(dy);
      pullRef.current = p;
      setPull(p);
      const ready = p >= THRESHOLD;
      if (ready && !armed.current && navigator.vibrate) navigator.vibrate(8);
      armed.current = ready;
      setPhase(ready ? 'armed' : 'pulling');
    };
    const onEnd = async () => {
      if (!start.current) return;
      start.current = null;
      armed.current = false;
      const p = pullRef.current;
      pullRef.current = 0;
      if (p < THRESHOLD) {
        setPull(0);
        setPhase('idle');
        return;
      }
      busy.current = true;
      setPhase('refreshing');
      setPull(REST);
      const minWait = new Promise((r) => setTimeout(r, motionAllowed() ? 700 : 200));
      const [ok] = await Promise.all([onRefresh().catch(() => false), minWait]);
      setPhase(ok ? 'done' : 'failed');
      setTimeout(() => {
        setPull(0);
        setPhase('idle');
        busy.current = false;
      }, ok ? 1000 : 2200);
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      html.classList.remove('ptr-on');
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [disabled, onRefresh]);

  // Yopilayotganda matn va belgi almashib ketmasin: oxirgi holat ko'rinib turib yuqoriga chiqadi.
  const last = useRef<Phase>('idle');
  if (phase !== 'idle') last.current = phase;
  const face = phase === 'idle' ? last.current : phase;
  return (
    <div
      className={`pr ${face} ${phase === 'idle' ? 'off' : ''}`}
      style={{ transform: `translate(-50%, ${pull - REST}px) scale(${0.9 + 0.1 * Math.min(1, pull / THRESHOLD)})`, opacity: Math.min(1, pull / 34) }}
      aria-hidden={phase === 'idle'}
      role="status"
    >
      <Dial progress={pull / THRESHOLD} phase={face} />
      <span className="pr-t">{LABEL[face]}</span>
    </div>
  );
}
