// Telefon qobig'i (egasi 2026-12-11, namunaviy video 1:1): tepada avatar va qo'ng'iroqcha,
// avatar bosilsa chapdan yon menyu chiqadi (pastki menyuga sig'magan bo'limlar shu yerda).
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from './Avatar';
import { Ic } from './Icons';
import { GlassThemeToggle } from './GlassThemeToggle';
import { useAccount } from '../state/account';
import './mobile-shell.css';

export interface DrawerItem<T extends string> { id: T; label: string; hint: string; icon: ReactNode }

export function MobileHead({ onMenu, onBell }: { onMenu: () => void; onBell: () => void }) {
  const { me } = useAccount();
  return (
    <div className="mh" data-no-morph>
      <button type="button" className="mh-ava" onClick={onMenu} aria-label="Menyuni ochish">
        <Avatar value={me.user?.avatar} size={40} />
      </button>
      <button type="button" className="mh-bell" onClick={onBell} aria-label="Signallar">
        <Ic name="bell" size={22} />
      </button>
    </div>
  );
}

export function SideDrawer<T extends string>({ open, items, active, onSelect, onClose }: {
  open: boolean; items: readonly DrawerItem<T>[]; active: T; onSelect: (id: T) => void; onClose: () => void;
}) {
  const { me, premium } = useAccount();
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.documentElement.classList.add('sd-open');
    return () => {
      window.removeEventListener('keydown', k);
      document.documentElement.classList.remove('sd-open');
    };
  }, [open, onClose]);
  return createPortal(
    <div className={`sd${open ? ' on' : ''}`} aria-hidden={!open}>
      <div className="sd-back" onClick={onClose} />
      <aside className="sd-panel" role="dialog" aria-label="Menyu">
        <span className="sd-bg" aria-hidden="true">
          <i /><i /><i /><b />
          <svg viewBox="0 0 680 160" preserveAspectRatio="none"><g>
            <path d="M0 110 C 60 80 110 140 170 110 S 280 80 340 110 S 450 140 510 110 S 620 80 680 110" />
            <path d="M0 130 C 60 100 110 155 170 130 S 280 100 340 130 S 450 155 510 130 S 620 100 680 130" />
          </g></svg>
        </span>
        <div className="sd-me">
          <Avatar value={me.user?.avatar} size={56} />
          <div>
            <b>{me.user?.name ?? 'Mehmon'}</b>
            <small>{premium ? 'Premium a\'zo' : me.user ? 'Bepul tarif' : 'Kirilmagan'}</small>
          </div>
          <button type="button" className="sd-x" onClick={onClose} aria-label="Yopish"><Ic name="close" size={18} /></button>
        </div>
        <nav className="sd-list">
          {items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              className={`sd-item${it.id === active ? ' on' : ''}`}
              style={{ '--k': i } as CSSProperties}
              tabIndex={open ? 0 : -1}
              onClick={() => { onSelect(it.id); onClose(); }}
            >
              <span className="sd-ic">{it.icon}</span>
              <span className="sd-txt"><b>{it.label}</b><small>{it.hint}</small></span>
              <Ic name="arrow" size={16} />
            </button>
          ))}
        </nav>
        <div className="sd-theme"><span>Ko'rinish</span><GlassThemeToggle /></div>
        <p className="sd-foot">ApexTrader</p>
      </aside>
    </div>,
    document.body,
  );
}
