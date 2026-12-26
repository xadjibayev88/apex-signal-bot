// Pastki menyu «Dock» — suyuq shisha (egasi 2026-12-26): 4 bo'lim va o'rtada Apex AI tomchisi (u bo'lim emas, yordamchini ochadi).
// Tanlangan joydagi tomchi yangi bo'limga cho'zilib oqib boradi; barmoqni menyu bo'ylab surib ham bo'lim tanlash mumkin.
// Orqasidagi sahifa chetlarida haqiqiy linzadek sinadi (ui/lens.ts). Ko'rinishi: ui/shell.css.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Ic, type IconName } from '../components/Icons';
import { haptic } from '../engine/tgui';
import { reducedMotion } from '../engine/reduce-motion';
import { useLens } from '../ui/lens';
import { whenCalm } from '../engine/calm';
import { loadVoice, openVoice, takeTip } from '../voice/open';

export type DockItem<T extends string> = { id: T; label: string; icon: IconName };

/** AI tugmasini istalgan joydan ochish uchun hodisa. */
export const AI_EVENT = 'apex:ai-open';
export const openAi = () => window.dispatchEvent(new Event(AI_EVENT));
const AI_SLOT = 2;
const PAD = 5;
/** Shuncha piksel yonga surilsa — bosish emas, tomchini sudrash. */
const DRAG_PX = 9;
/** Tomchi shuncha bosib turilsa — ovozli suhbat (tez bosilsa yozma suhbat). */
const HOLD_MS = 260;
/** «Bosib turib gapiring» eslatmasi: birinchi ekran tinchigach chiqadi, o'zi ketadi. */
const TIP_AFTER_MS = 2400, TIP_MS = 5200;

function DockInner<T extends string>({ items, active, onSelect, aiOpen }: { items: readonly DockItem<T>[]; active: T; onSelect: (id: T) => void; aiOpen: boolean }) {
  // 5 ta joy: 0,1 — bo'limlar, 2 — AI, 3,4 — bo'limlar.
  const slots = [items[0], items[1], null, items[2], items[3]];
  const idx = slots.findIndex((s) => s?.id === active);
  const glass = useLens<HTMLElement>();
  const nav = useRef<HTMLElement | null>(null);
  const setNav = useCallback((el: HTMLElement | null) => { nav.current = el; glass(el); }, [glass]);
  const drop = useRef<HTMLSpanElement>(null);
  const was = useRef(idx);
  const grab = useRef<{ x: number; id: number; on: boolean; at: number } | null>(null);
  const swallow = useRef(false);
  const hold = useRef(0);
  const [swell, setSwell] = useState(false);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    let a = 0, b = 0, gone = false;
    whenCalm(() => {
      if (gone) return;
      a = window.setTimeout(() => {
        const h = document.documentElement;
        if (h.dataset.over || h.dataset.sheet || h.classList.contains('is-locked') || !takeTip()) return;
        setTip(true);
        b = window.setTimeout(() => setTip(false), TIP_MS);
      }, TIP_AFTER_MS);
    });
    return () => { gone = true; window.clearTimeout(a); window.clearTimeout(b); };
  }, []);
  const letGo = () => { window.clearTimeout(hold.current); hold.current = 0; setSwell(false); };
  const pressAi = (e: PointerEvent) => {
    if (!e.isPrimary || e.button) return;
    setSwell(true);
    setTip(false);
    void loadVoice().catch(() => undefined);
    hold.current = window.setTimeout(() => {
      letGo();
      grab.current = null;
      swallow.current = true; // barmoq ko'tarilganda yozma suhbat ochilib ketmasin
      const free = () => { window.setTimeout(() => { swallow.current = false; }, 60); };
      window.addEventListener('pointerup', free, { once: true });
      window.addEventListener('pointercancel', free, { once: true });
      openVoice(true);
    }, HOLD_MS);
  };

  useLayoutEffect(() => {
    const el = drop.current, a = was.current;
    was.current = idx;
    if (!el || a === idx || a < 0 || idx < 0 || reducedMotion()) return;
    const from = el.dataset.from ? Number(el.dataset.from) : a; // sudrab kelingan bo'lsa — barmoq qo'ygan joydan
    delete el.dataset.from;
    const far = Math.abs(idx - from), way = Math.sign(idx - from);
    if (far < 0.02) return;
    el.animate(
      [
        { translate: `${from * 100}% 0`, scale: '1 1', easing: 'cubic-bezier(.4, 0, .6, 1)' },
        { translate: `${(from + (idx - from) * 0.52) * 100}% 0`, scale: `${1 + Math.min(0.62, far * 0.24)} .74`, offset: 0.36, easing: 'cubic-bezier(.2, .7, .3, 1)' },
        { translate: `${(idx + way * 0.05) * 100}% 0`, scale: '.93 1.07', offset: 0.7, easing: 'ease-in-out' },
        { translate: `${idx * 100}% 0`, scale: '1 1' },
      ],
      { duration: 440 + far * 40 },
    );
  }, [idx]);

  // Tomchini barmoq bilan sudrash
  const cell = () => (nav.current!.clientWidth - PAD * 2) / slots.length;
  const down = (e: PointerEvent) => { if (e.isPrimary && !e.button) grab.current = { x: e.clientX, id: e.pointerId, on: false, at: idx }; };
  const move = (e: PointerEvent) => {
    const g = grab.current, el = drop.current;
    if (!g || !el || g.id !== e.pointerId) return;
    if (!g.on) {
      if (Math.abs(e.clientX - g.x) < DRAG_PX) return;
      g.on = true;
      letGo();
      nav.current!.setPointerCapture(e.pointerId);
      nav.current!.classList.add('drag');
    }
    const r = nav.current!.getBoundingClientRect();
    const at = Math.max(0, Math.min(slots.length - 1, (e.clientX - r.left - PAD) / cell() - 0.5));
    if (Math.round(at) !== Math.round(g.at)) haptic();
    g.at = at;
    el.style.translate = `${at * 100}% 0`;
  };
  const up = (e: PointerEvent) => {
    const g = grab.current, el = drop.current;
    grab.current = null;
    letGo();
    if (!g?.on || !el || !nav.current) return;
    nav.current.classList.remove('drag');
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 60);
    const to = e.type === 'pointercancel' ? idx : Math.round(g.at);
    el.style.translate = '';
    if (to === AI_SLOT) { settle(el, g.at); openAi(); return; }
    if (to === idx) return settle(el, g.at);
    el.dataset.from = String(g.at);
    onSelect(slots[to]!.id);
  };
  const settle = (el: HTMLElement, from: number) => el.animate([{ translate: `${from * 100}% 0`, scale: '1.08 1.12' }, { translate: `${idx * 100}% 0`, scale: '1 1' }], { duration: 380, easing: 'cubic-bezier(.23, 1, .32, 1)' });
  useEffect(() => () => { grab.current = null; window.clearTimeout(hold.current); }, []);

  return (
    <nav
      ref={setNav} className="nx-dock" aria-label="Asosiy bo'limlar" style={{ '--slot': Math.max(0, idx) } as CSSProperties}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClickCapture={(e) => { if (swallow.current) { e.stopPropagation(); e.preventDefault(); } }}
    >
      <span ref={drop} className={`nx-dock-ind ${idx < 0 ? 'none' : ''}`} aria-hidden="true" />
      {tip && <span className="nx-tip" role="status">Bosib turib gapiring</span>}
      {slots.map((s) =>
        s ? (
          <button
            key={s.id} type="button" className={`nx-dock-tab ${s.id === active ? 'on' : ''}`} aria-current={s.id === active ? 'page' : undefined}
            onClick={() => { haptic(); onSelect(s.id); }}
          >
            <span className="nx-dock-ic"><Ic name={s.icon} size={26} /></span>
            <span className="nx-dock-l">{s.label}</span>
          </button>
        ) : (
          <button
            key="ai" type="button" className={`nx-dock-ai ${aiOpen ? 'on' : ''} ${swell ? 'swell' : ''}`} aria-label="Apex AI yordamchisi. Gapirish uchun bosib turing"
            onPointerDown={pressAi} onContextMenu={(e) => e.preventDefault()} onClick={() => { haptic('light'); openAi(); }}
          >
            <img src="./ui/tomchi-sm.webp" alt="" width={62} height={62} draggable={false} />
            <span className="nx-dock-l">Apex AI</span>
          </button>
        ),
      )}
    </nav>
  );
}

export const Dock = memo(DockInner) as typeof DockInner;
