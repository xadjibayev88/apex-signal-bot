// Maskot foydalanuvchini kuzatadi (egasi 2026-12-19): har sahifada o'z kayfiyati, uzoq tinch qolsa uxlaydi,
// qaytib tegilsa cho'chib uyg'onadi, kerak paytda burchakdagi maskot yonida gap yozadi.
import { useEffect, useRef, useState } from 'react';
import { Pal, type PalKind } from './Pal';
import { createPortal } from 'react-dom';
import { palMood, palSay, palHush, startPalEyes, usePal, PAL_FACES, type PalMood } from './pal-store';

export type PalLine = { text: string; mood?: PalMood };
type Props = {
  app: string;
  /** Sahifa (hash) → kirganda kayfiyat va kunda bir marta aytiladigan gap. */
  pages: Record<string, { mood: PalMood; say?: string }>;
  /** Har daqiqada tekshiriladigan vaziyatlar: gap qaytarsa — aytiladi (bir xil gap kunda bir marta). */
  watch?: () => PalLine | null;
  hidden?: boolean;
  /** Qaysi maskot ilova bo'ylab uchib yuradi. */
  kind: PalKind;
};

const today = () => new Date().toISOString().slice(0, 10);
function once(key: string): boolean {
  try {
    const k = `pal.${key}`;
    if (localStorage.getItem(k) === today()) return false;
    localStorage.setItem(k, today());
    return true;
  } catch { return false; }
}

export function PalWatcher({ app, pages, watch, hidden, kind }: Props) {
  const pal = usePal();
  const asleep = useRef(false);
  const watchRef = useRef(watch);
  watchRef.current = watch;

  useEffect(() => { startPalEyes(); }, []);

  // Sahifa almashganda: kayfiyat va (kunda bir marta) salom gapi.
  useEffect(() => {
    const onRoute = () => {
      const id = location.hash.replace('#/', '').split(/[/?]/)[0] || Object.keys(pages)[0];
      const pg = pages[id];
      if (!pg) return;
      if (pg.say && once(`${app}.page.${id}`)) window.setTimeout(() => palSay(pg.say!, pg.mood), 900);
      else palMood(pg.mood, 2600);
    };
    onRoute();
    window.addEventListener('hashchange', onRoute);
    return () => window.removeEventListener('hashchange', onRoute);
  }, [app, pages]);

  // 40 soniya hech narsa qilinmasa — uxlaydi; tegilganda cho'chib uyg'onadi.
  useEffect(() => {
    let t = 0;
    const arm = () => {
      clearTimeout(t);
      if (asleep.current) {
        asleep.current = false;
        palMood('shock', 900);
      }
      t = window.setTimeout(() => { asleep.current = true; palMood('sleep'); }, 40_000);
    };
    arm();
    const evs = ['pointerdown', 'keydown', 'scroll'] as const;
    evs.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, arm)); };
  }, []);

  // Vaziyatlarni kuzatish (eslatmalar, yangi signallar va h.k.).
  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      const line = watchRef.current?.();
      if (line && once(`${app}.say.${line.text}`)) palSay(line.text, line.mood ?? 'curious', 6500);
    };
    const first = window.setTimeout(check, 6000);
    const t = window.setInterval(check, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [app]);

  return hidden ? null : <PalFlyer kind={kind} say={pal.say} sayId={pal.sayId} />;
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ARRIVE: PalMood[] = ['wink', 'love', 'curious', 'cheer', 'think', 'happy', 'listen', 'laugh', 'proud', 'star', 'cool', 'silly'];
const SIZE = 68;

/** Maskot ilova bo'ylab uchib yuradi: har bir necha soniyada yangi joyga egri yo'l bilan uchadi,
 *  yetib borgach biror hissiyot ko'rsatadi. Bosilsa — yordamchi ochiladi. Gap bo'lsa, joyida turib gapiradi. */
function PalFlyer({ kind, say, sayId }: { kind: PalKind; say: string | null; sayId: number }) {
  const still = reduced();
  const spot = () => {
    const w = window.innerWidth, h = window.innerHeight;
    return { x: 10 + Math.random() * Math.max(40, w - SIZE - 20), y: 96 + Math.random() * Math.max(60, h - SIZE - 300) };
  };
  const home = () => ({ x: window.innerWidth - SIZE - 14, y: window.innerHeight - SIZE - 150 });
  const [pos, setPos] = useState(home);
  const [flying, setFlying] = useState(false);
  const flyingRef = useRef(false);
  flyingRef.current = flying;
  const [left, setLeft] = useState(false);
  const sayRef = useRef(say);
  sayRef.current = say;

  useEffect(() => {
    document.documentElement.classList.add('pal-fly-on');
    return () => document.documentElement.classList.remove('pal-fly-on');
  }, []);

  useEffect(() => {
    if (still) return;
    let t = 0;
    const hop = () => {
      t = window.setTimeout(() => {
        if (!document.hidden && !sayRef.current && !document.querySelector('.zy-card, .cb, .in')) {
          setPos((p) => {
            const n = Math.random() < 0.3 ? home() : spot();
            setLeft(n.x < p.x);
            return n;
          });
          setFlying(true);
          window.setTimeout(() => { setFlying(false); palMood(ARRIVE[Math.floor(Math.random() * ARRIVE.length)], 2600); }, 2300);
        }
        hop();
      }, 7000 + Math.random() * 6000);
    };
    hop();
    const onResize = () => setPos(home());
    window.addEventListener('resize', onResize);
    return () => { clearTimeout(t); window.removeEventListener('resize', onResize); };
  }, [still]);

  const [covered, setCovered] = useState(false);
  // Tasodifiy qiliqlar: tebranish, sakrash, aylanish, siqilish, raqs (Duolingo uslubi).
  const [fx, setFx] = useState('');
  useEffect(() => {
    if (still) return;
    const FX = ['wiggle', 'jump', 'spin', 'squish', 'dance', 'wave', 'clap', 'hug', 'point', 'shrug', 'flex', 'salute', 'bow', 'peek', 'hop', 'wave', 'jump'];
    let t = 0;
    const tick = () => {
      t = window.setTimeout(() => {
        if (!document.hidden && !flyingRef.current && !sayRef.current) {
          setFx(FX[Math.floor(Math.random() * FX.length)]);
          // Har qiliqqa tasodifiy yuz: 20 yuz × 17 harakat = 300+ xil holat.
          if (Math.random() < 0.75) palMood(PAL_FACES[Math.floor(Math.random() * 17)], 1900);
          window.setTimeout(() => setFx(''), 1700);
        }
        tick();
      }, 3200 + Math.random() * 3200);
    };
    tick();
    return () => clearTimeout(t);
  }, [still]);
  useEffect(() => {
    const id = window.setInterval(() => setCovered(!!document.querySelector('.zy-card, .cb, .in')), 400);
    return () => clearInterval(id);
  }, []);
  const open = () => { palHush(); setFx('squish'); window.setTimeout(() => (document.querySelector('.zy-launch') as HTMLElement | null)?.click(), 260); };
  const bubbleLeft = pos.x > window.innerWidth / 2;
  return createPortal(
    <div className={`pal-fly ${covered ? 'pal-covered' : ''} ${flying ? 'pal-flying' : fx ? `pal-fx-${fx}` : ''} ${left ? 'pal-left' : ''}`} style={{ transform: `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)` }}>
      {say && (
        <button key={sayId} type="button" className={`pal-say ${bubbleLeft ? 'pal-say-l' : 'pal-say-r'}`} onClick={open}>{say}</button>
      )}
      <button type="button" className="pal-fly-btn" onClick={open} aria-label="Yordamchini ochish">
        <span className="pal-fly-tilt"><Pal kind={kind} size={SIZE} /></span>
      </button>
    </div>,
    document.body,
  );
}
