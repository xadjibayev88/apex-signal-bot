// Balansni yashirish: summaning ustiga ikki marta bosilsa raqamlar shisha munchoqlarga yig'iladi, yana ikki marta bosilsa ochiladi
// (egasi 2026-12-26, tepadagi ko'z tugmasi o'rniga). Balans va Asosiy sahifada bitta holat: biri yashirilsa, ikkinchisi ham yashirinadi,
// shu qurilmada eslab qolinadi. Balans sahifasida bir marta bosilsa yoki birinchi kunlari yozuv o'rnida eslatma chiqadi — sahifa
// siljimaydi. Klaviatura va ekran o'quvchida bitta bosish yetadi.
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from 'react';
import { Money } from '../components/ao/Money';
import { haptic } from '../engine/tgui';
import { uiSound } from '../engine/uisound';
import { GlassNum } from '../ui/GlassNum';
import { TAP_GAP_MS, taps, type Tap } from './taps';

const KEY = 'apex.hideBalance', TIP = 'apex.hideTip', TIPS = 2;
const TIP_AFTER_MS = 1800, TIP_MS = 4200, TIP_TAP_MS = 2400;
const read = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* xotira yopiq */ } };

let off = read(KEY) === '1';
const subs = new Set<() => void>();
const watch = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
const flip = () => { off = !off; write(KEY, off ? '1' : '0'); subs.forEach((f) => f()); };

export function HideAmount({ value, label, className = '', quick }: { value: number; label?: string; className?: string; quick?: boolean }) {
  const hidden = useSyncExternalStore(watch, () => off);
  const [tip, setTip] = useState(false);
  const last = useRef<Tap | null>(null), timer = useRef(0), head = useRef<HTMLSpanElement>(null);
  const show = (after: number, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setTip(true); timer.current = window.setTimeout(() => setTip(false), ms); }, after);
  };
  // Yashirin turgan bo'lim oldindan quriladi: eslatma faqat sahifa haqiqatan ko'ringanda sanaladi
  useEffect(() => {
    const el = head.current, n = Number(read(TIP)) || 0;
    if (!el || n >= TIPS || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); write(TIP, String(n + 1)); show(TIP_AFTER_MS, TIP_MS); } }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const toggle = () => {
    window.clearTimeout(timer.current);
    setTip(false);
    write(TIP, String(TIPS)); // o'rgandi: eslatma boshqa o'zi chiqmaydi
    haptic('medium');
    uiSound(hidden ? 'on' : 'off');
    flip();
  };
  const tap = (e: MouseEvent) => {
    if (e.detail === 0) return toggle(); // klaviatura yoki ekran o'quvchi
    const t: Tap = { at: performance.now(), x: e.clientX, y: e.clientY };
    if (taps(last.current, t)) { last.current = null; return toggle(); }
    last.current = t;
    if (label) show(TAP_GAP_MS + 20, TIP_TAP_MS);
  };
  return (
    <>
      {label && <span ref={head} className={`nx-mono ha-l ${tip ? 'tip' : ''}`}><span>{label}</span><span aria-hidden={!tip}>{hidden ? "Ko'rsatish uchun ikki marta bosing" : 'Yashirish uchun ikki marta bosing'}</span></span>}
      <button type="button" className={`ha ${className} ${hidden ? 'off' : ''}`} onClick={tap} data-sfx="off" data-no-ink="" aria-pressed={hidden} aria-label={hidden ? "Balans yashirilgan, ko'rsatish" : `$${value.toFixed(2)}, balansni yashirish`}>
        <span className="ha-n" aria-hidden="true"><Money value={value} quick={quick} /></span>
        <span className="ha-d" aria-hidden="true"><GlassNum text="$" />{Array.from({ length: 5 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</span>
      </button>
    </>
  );
}
