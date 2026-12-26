// Profil bo'limi oynasi: sarlavha, yopish tugmasi va aylanadigan tarkib. Ichidan boshqa oynalar (PIN, sessiyalar) ustiga ochiladi.
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { Art3D, type ArtKind } from './Art3D';

export function ProfileSheet({ title, art, onClose, children }: { title: string; art: ArtKind; onClose: () => void; children: ReactNode }) {
  const back = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    head.current?.focus({ preventScroll: true });
    // Ustida boshqa oyna tursa, Escape avval o'shanga tegishli.
    const top = () => { const all = document.querySelectorAll('.modal-back, .vault, .px-wiz'); return all[all.length - 1] === back.current; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && top()) onClose(); };
    const tgBack = (e: Event) => { if (top()) { e.preventDefault(); onClose(); } };   // Telegram «orqaga»: avval oyna yopiladi
    window.addEventListener('keydown', esc);
    window.addEventListener('apex:back', tgBack);
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('apex:back', tgBack); from?.focus?.({ preventScroll: true }); };
  }, [onClose]);
  return createPortal(
    <div ref={back} className="modal-back nx-back pf-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet nx-sheet pf-sheet nx-profile-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <span className="nx-grab" aria-hidden="true" />
        <header className="pf-h">
          <h3 ref={head} tabIndex={-1}>{title}</h3>
          <Art3D kind={art} size={76} />
          <button type="button" className="nx-icon-btn" onClick={onClose} aria-label="Yopish"><Ic name="close" size={20} /></button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
