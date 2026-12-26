// Kompyuterda (keng ekran) pastki menyu yo'q: jonli Apex AI tomchisi yon panelda turadi (egasi 2026-12-26: «Apex AI kompyuterda ko'rinmayapti»).
// Telefondagidek: bir marta bosilsa — jonli suhbat, bosib turilsa — savol qo'yib yuborilganda tugaydi. Oyna shu tomchidan ochiladi (voice/fold.ts).
import { memo, useEffect, useRef, useState, type PointerEvent } from 'react';
import { DockDrop } from '../ui/Drop';
import { popDrop } from '../ui/dropLive';
import { HOLD_MS, loadVoice, openVoice } from '../voice/open';

export const SideAi = memo(function SideAi({ open }: { open: boolean }) {
  const timer = useRef(0), held = useRef(false);
  const [swell, setSwell] = useState(false);
  const letGo = () => { window.clearTimeout(timer.current); setSwell(false); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const press = (e: PointerEvent) => {
    if (!e.isPrimary || e.button) return;
    held.current = false;
    setSwell(true);
    popDrop(0.7);
    void loadVoice().catch(() => undefined);
    timer.current = window.setTimeout(() => { letGo(); held.current = true; openVoice(true); }, HOLD_MS);
  };
  return (
    <button
      type="button" className={`side-ai ${open ? 'on' : ''} ${swell ? 'swell' : ''}`} aria-label="Apex AI bilan ovozli suhbat"
      onPointerDown={press} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo} onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() => popDrop(0.4)}
      onClick={() => { if (held.current) held.current = false; else openVoice(false); }}
    >
      <DockDrop />
      <span><b>Apex AI</b><small>Bosing va gapiring</small></span>
    </button>
  );
});
