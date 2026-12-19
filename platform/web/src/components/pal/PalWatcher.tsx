// Maskot foydalanuvchini kuzatadi (egasi 2026-12-19): har sahifada o'z kayfiyati, uzoq tinch qolsa uxlaydi,
// qaytib tegilsa cho'chib uyg'onadi, kerak paytda burchakdagi maskot yonida gap yozadi.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { palMood, palSay, palHush, startPalEyes, usePal, type PalMood } from './pal-store';

export type PalLine = { text: string; mood?: PalMood };
type Props = {
  app: string;
  /** Sahifa (hash) → kirganda kayfiyat va kunda bir marta aytiladigan gap. */
  pages: Record<string, { mood: PalMood; say?: string }>;
  /** Har daqiqada tekshiriladigan vaziyatlar: gap qaytarsa — aytiladi (bir xil gap kunda bir marta). */
  watch?: () => PalLine | null;
  hidden?: boolean;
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

export function PalWatcher({ app, pages, watch, hidden }: Props) {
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

  if (hidden || !pal.say) return null;
  return createPortal(
    <button
      key={pal.sayId}
      type="button"
      className="pal-say"
      onClick={() => { palHush(); (document.querySelector('.zy-launch') as HTMLElement | null)?.click(); }}
    >
      {pal.say}
    </button>,
    document.body,
  );
}
