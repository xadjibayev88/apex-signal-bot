// Yangi pastki navigatsiya «Dock» (Aurora Obsidian, 2026-12-22): 4 ta bo'lim nomi bilan, o'rtada ko'tarilgan
// AI shar tugmasi (bo'lim emas — yordamchini ochadi). Faol bo'lim ostida nur chizig'i prujina bilan suriladi.
// Telegram xavfsiz zonasi hisobga olinadi; kontent pastdan dock balandligicha joy oladi (nx.css).
import { memo, type CSSProperties, type ReactNode } from 'react';
import { haptic } from '../engine/tgui';
import { AiOrb } from './ApexAI';

export type DockItem<T extends string> = { id: T; label: string; icon: (on: boolean) => ReactNode };

/** AI tugmasini istalgan joydan ochish uchun hodisa. */
export const AI_EVENT = 'apex:ai-open';
export const openAi = () => window.dispatchEvent(new Event(AI_EVENT));

function DockInner<T extends string>({ items, active, onSelect, aiOpen }: { items: readonly DockItem<T>[]; active: T; onSelect: (id: T) => void; aiOpen: boolean }) {
  // 5 ta joy: 0,1 — bo'limlar, 2 — AI, 3,4 — bo'limlar.
  const slots = [items[0], items[1], null, items[2], items[3]];
  const idx = slots.findIndex((s) => s?.id === active);
  return (
    <>
    <i className="nx-dock-fade" aria-hidden="true" />
    <nav className="nx-dock" aria-label="Asosiy bo'limlar" style={{ '--slot': idx < 0 ? 0 : idx } as CSSProperties}>
      <span className={`nx-dock-ind ${idx < 0 ? 'none' : ''}`} aria-hidden="true" />
      {slots.map((s, i) =>
        s ? (
          <button
            key={s.id}
            type="button"
            className={`nx-dock-tab ${s.id === active ? 'on' : ''}`}
            aria-current={s.id === active ? 'page' : undefined}
            onClick={() => {
              haptic();
              onSelect(s.id);
            }}
          >
            <span className="nx-dock-ic">{s.icon(s.id === active)}</span>
            <span className="nx-dock-l">{s.label}</span>
          </button>
        ) : (
          <button key={`ai-${i}`} type="button" className={`nx-dock-ai ${aiOpen ? 'on' : ''}`} aria-label="Apex AI yordamchisi" onClick={() => { haptic('light'); openAi(); }}>
            <AiOrb size={46} />
            <span className="nx-dock-l">Apex AI</span>
          </button>
        ),
      )}
    </nav>
    </>
  );
}

export const Dock = memo(DockInner) as typeof DockInner;
