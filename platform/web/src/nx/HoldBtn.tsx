// Bosib turib tasdiqlash: pul bilan bog'liq qadamda tasodifiy bosish o'tmaydi. Naqsh manbasi: 21ar/open-ui, shot 2036.
// Ekran o'quvchisi bosib tura olmaydi, shuning uchun u oddiy bosishda alohida savol oladi.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { confirmAction, haptic } from '../engine/tgui';
import { Ic } from '../components/Icons';

const HOLD_MS = 900;

export function HoldBtn({ label, ask, onDone, disabled, busy, busyLabel, danger }: { label: string; /** Ekran o'quvchisi uchun savol. */ ask: string; onDone: () => void; disabled?: boolean; busy?: boolean; busyLabel: string; danger?: boolean }) {
  const [on, setOn] = useState(false);
  const [short, setShort] = useState(false);
  const t = useRef(0);
  const touched = useRef(false);
  const off = disabled || busy;
  useEffect(() => () => clearTimeout(t.current), []);
  useEffect(() => { if (off) { clearTimeout(t.current); setOn(false); } }, [off]);
  const start = () => {
    if (off) return;
    touched.current = true;
    clearTimeout(t.current);
    setShort(false);
    setOn(true);
    haptic();
    t.current = window.setTimeout(() => { setOn(false); haptic('medium'); onDone(); }, HOLD_MS);
  };
  const stop = () => {
    if (!on) return;
    clearTimeout(t.current);
    setOn(false);
    setShort(true);
  };
  const isKey = (k: string) => k === ' ' || k === 'Enter';
  return (
    <button
      type="button" data-sfx="off" className={`nx-btn nx-hold ${danger ? 'danger' : ''} ${on ? 'on' : ''}`} disabled={off} style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); start(); }}
      onPointerUp={stop} onPointerCancel={stop} onBlur={stop}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (on && (e.clientY < r.top - 24 || e.clientY > r.bottom + 24 || e.clientX < r.left - 24 || e.clientX > r.right + 24)) stop(); }}
      onKeyDown={(e) => { if (isKey(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }} onKeyUp={(e) => { if (isKey(e.key)) { e.preventDefault(); stop(); } }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        const real = touched.current;
        touched.current = false;
        if (!real && e.detail === 0) void confirmAction(ask).then((ok) => { if (ok) onDone(); });
      }}
    >
      <i className="nx-hold-f" aria-hidden="true" />
      <span>{busy ? busyLabel : on ? "Qo'yib yubormang…" : short ? 'Oxirigacha bosib turing' : label}</span>
      <span className="nx-btn-ic"><Ic name="check" size={16} /></span>
    </button>
  );
}
