// Joy oxirgi safar qancha baland edi — shu qurilmada eslab qolinadi. Yuklanayotganda o'sha balandlik ushlab turiladi,
// shuning uchun ma'lumot kelganda pastdagi narsalar sakramaydi. Faqat son saqlanadi.
import { useEffect, useState, type RefObject } from 'react';

const KEY = 'apex.h.';
const SETTLE_MS = 900; // tarkib tinchigach yoziladi
const LOADING = '.nx-skel-card, .px-chart-none.wait';

const read = (key: string): number => { try { return Math.min(1400, Number(localStorage.getItem(KEY + key)) || 0); } catch { return 0; } };
const write = (key: string, v: number | null): void => { try { if (v == null) localStorage.removeItem(KEY + key); else localStorage.setItem(KEY + key, String(v)); } catch { /* xotira yopiq */ } };

/** Eslab qolingan balandlik (0 — hali yo'q). `ready` bo'lgach haqiqiy balandlik yozib boriladi, `forget` — o'chiriladi. */
export function useKeep(key: string, ref: RefObject<HTMLElement>, ready: boolean, forget = false): number {
  const [h] = useState(() => read(key));
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    let t = 0;
    const save = () => { if (el.offsetHeight > 120 && !el.matches(LOADING) && !el.querySelector(LOADING)) write(key, el.offsetHeight); };
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(save, SETTLE_MS); });
    ro.observe(el);
    return () => { clearTimeout(t); ro.disconnect(); };
  }, [key, ref, ready]);
  useEffect(() => { if (forget) write(key, null); }, [key, forget]);
  return h;
}
