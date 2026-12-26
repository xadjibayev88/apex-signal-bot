// Surib tasdiqlash: tomchini oxirigacha sursangiz amal bajariladi (tasodifiy bosishdan himoya).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Ic } from '../components/Icons';

const KNOB = 64;

export function SwipeConfirm({ label, busyLabel, busy, onConfirm }: { label: string; busyLabel: string; busy: boolean; onConfirm: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const start = useRef(0);
  const max = () => (track.current ? track.current.clientWidth - KNOB - 6 : 200);
  useEffect(() => { if (!busy) setX(0); }, [busy]);
  const stop = () => { setDrag(false); setX(0); };
  return (
    <div ref={track} className={`swc ${drag ? 'drag' : ''} ${busy ? 'busy' : ''}`} style={{ '--p': x / max() } as CSSProperties}>
      <span className="swc-fill" style={{ width: `${x + KNOB - 4}px` }} />
      <span className="swc-label">{busy ? busyLabel : label}</span>
      <button
        type="button" className="swc-knob" aria-label={label} disabled={busy} style={{ transform: `translateX(${x}px)` }}
        onPointerDown={(e) => { start.current = e.clientX - x; setDrag(true); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag) setX(Math.max(0, Math.min(max(), e.clientX - start.current))); }}
        onPointerUp={() => { if (x >= max() * 0.88) { setDrag(false); setX(max()); onConfirm(); } else stop(); }}
        onPointerCancel={stop}
      >
        <Ic name="arrow" size={22} />
      </button>
    </div>
  );
}
