// Bosish — butun ilova uchun bitta joyda. «Aurora shisha» (egasi 2026-12-26): tugma suyuqlikdek yoziladi.
// 1) Barmoq tekkan zahoti element yonga yoyilib, bo'yi pasayadi (100 ms), qo'yib yuborilganda tomchidek tebranib joyiga
//    qaytadi. Dumaloq tugma ko'proq, tabletka kamroq yoyiladi, keng karta butunicha botadi. Hammasi WAAPI `scale`.
// 2) Barmoq ostida shisha ichidan yorug'lik yonadi, qo'yib yuborilganda shu nuqtadan suv halqasi tarqaladi. Ikkalasi
//    body'dagi alohida qatlamda, element shaklida kesiladi.
// 3) Bosilgan tugmadagi belgi o'z harakatini qiladi: `data-play` (ui/icons.css).
// 4) CSS'dagi eski `:active { transform }` qoidalari olib tashlanadi: Android'da ular 100 ms kech ishlab, uzilib qaytardi.
// 5) Bosilganda (aylantirishda emas) — turiga mos ovoz (engine/uisound.ts) va yengil tebranish.
// «Harakatni kamaytirish»da — faqat yorqinlik o'zgaradi.
import { haptic } from './tgui';
import { installUiSound, soundFor, uiSound } from './uisound';

const TARGET = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="checkbox"], summary, .press';
const SKIP = 'input, textarea, select, [data-no-press], .hold-btn, .hold-btn *';
const NO_INK = '.nx-dock, .px-sw, .swc, .vault-pad, [data-no-ink]';
/** Tomchi menyusida faqat belgi yoziladi: yorug' tomchi alohida suriladi. */
const STILL = '.nx-dock-tab, .nx-seg button, .px-tabs button, .seg button, .px-sw, .swc-knob';
const EASE_DOWN = 'cubic-bezier(.2, 0, 0, 1)';
const EASE_WOBBLE = 'cubic-bezier(.35, 0, .25, 1)';
const DOWN_MS = 100;
const UP_MS = 560;
const PLAY_MS = 900;
/** Bosish effektining o'zi tugmani bir necha piksel suradi — shundan ko'pi haqiqiy siljish. */
const MOVED_PX = 14;
/** Qo'yib yuborish hodisasi kelmasa ham (WebView, tizim oynasi) tugma shu vaqtdan keyin o'z holiga qaytadi. */
const MAX_HOLD_MS = 1500;

/** `.btn:active`, `.btn:active:not(:disabled)` — bosish harakati shu elementning o'zida. */
const OWN_ACTIVE = /:active(:not\([^()]*(\([^()]*\))?[^()]*\))*$/;
let seenSheets = 0;

/** CSS'dagi bosish harakatlarini shu qatlam o'z zimmasiga oladi (rang va soya qoidalari qoladi). */
function takeOver(): void {
  seenSheets = document.styleSheets.length;
  const walk = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSStyleRule) {
        if (!r.selectorText.includes(':active') || !OWN_ACTIVE.test(r.selectorText) || r.selectorText.includes('hold-btn')) continue;
        r.style.removeProperty('transform');
        r.style.removeProperty('scale');
      } else if ('cssRules' in r) {
        try { walk((r as CSSGroupingRule).cssRules); } catch { /* yo'q */ }
      } else if ((r as CSSImportRule).styleSheet) {
        try { walk((r as CSSImportRule).styleSheet!.cssRules); } catch { /* boshqa domen */ }
      }
    }
  };
  for (const sh of Array.from(document.styleSheets)) {
    try { walk(sh.cssRules); } catch { /* boshqa domen jadvali */ }
  }
}

const reduced = () =>
  document.documentElement.getAttribute('data-motion') === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Element bosilganda qanday yoyiladi: [eni, bo'yi]. Hajm saqlanadi: eni oshsa, bo'yi kamayadi. */
export function squash(w: number, h: number): [number, number] {
  if (w < 90 && h < 90) return [1.09, 0.9];
  if (w > 220 && h > 76) return [0.982, 0.982];
  return [1 + Math.min(0.05, 9 / w), 1 - Math.min(0.08, 4 / h)];
}

/** Tomchidek qaytish: oshib ketadi, teskari yoyiladi va tinchiydi. */
export function wobble([sx, sy]: [number, number], base = 1): Keyframe[] {
  const at = (k: number): string => `${(base * (1 + (sx - 1) * k)).toFixed(4)} ${(base * (1 + (sy - 1) * k)).toFixed(4)}`;
  return [{ scale: at(1), easing: EASE_WOBBLE }, { scale: at(-0.5), offset: 0.36, easing: EASE_WOBBLE }, { scale: at(0.2), offset: 0.66, easing: EASE_WOBBLE }, { scale: at(0) }];
}

/** Och matnli (to'q yoki rangli) tugmada — oq yorug'lik, to'q matnlida — binafsha-ko'k. */
function lightOf(cs: CSSStyleDeclaration): string {
  const m = /rgba?\(([^)]+)\)/.exec(cs.color);
  const [r, g, b] = m ? m[1].split(',').map((v) => parseFloat(v)) : [255, 255, 255];
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '255, 255, 255' : '104, 112, 255';
}

/** Tugma ekrandan ketdimi yoki bosilgan joyidan siljidimi. */
function goneFrom(el: HTMLElement, was: DOMRect): boolean {
  if (!el.isConnected || el.closest('[hidden]')) return true;
  const r = el.getBoundingClientRect();
  const dx = Math.abs(r.left + r.width / 2 - (was.left + was.width / 2));
  const dy = Math.abs(r.top + r.height / 2 - (was.top + was.height / 2));
  return r.width === 0 || dx > MOVED_PX || dy > MOVED_PX;
}

interface Ink { box: HTMLElement; follow: (x: number, y: number) => void; release: () => void }

function ink(el: HTMLElement, rect: DOMRect, cs: CSSStyleDeclaration, x: number, y: number): Ink | null {
  if (rect.width < 8 || rect.height < 8) return null;
  const rgb = lightOf(cs);
  const box = document.createElement('div');
  box.className = 'tap-ink-box';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;border-radius:${cs.borderRadius};--l:${rgb};`;
  const glow = document.createElement('i');
  const lx = x - rect.left, ly = y - rect.top;
  glow.style.left = `${lx}px`;
  glow.style.top = `${ly}px`;
  box.appendChild(glow);
  document.body.appendChild(box);
  glow.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 180, easing: EASE_DOWN, fill: 'forwards' });
  let gone = false;
  return {
    box,
    follow: (nx, ny) => { glow.style.translate = `${nx - x}px ${ny - y}px`; },
    release: () => {
      if (gone) return;
      gone = true;
      const far = Math.hypot(Math.max(lx, rect.width - lx), Math.max(ly, rect.height - ly)) * 1.15;
      const ring = document.createElement('s');
      ring.style.cssText = `left:${lx - far}px;top:${ly - far}px;width:${far * 2}px;height:${far * 2}px;`;
      box.appendChild(ring);
      ring.animate([{ transform: 'scale(.14)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.16, .8, .3, 1)', fill: 'forwards' });
      glow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, easing: 'ease-out', fill: 'forwards' }).onfinish = () => box.remove();
      // Sahifa almashdi yoki tugma surildi — yorug'lik eski joyda osilib qolmaydi.
      for (const ms of [40, 120]) window.setTimeout(() => box.isConnected && goneFrom(el, rect) && box.remove(), ms);
    },
  };
}

const targetOf = (t: EventTarget | null): HTMLElement | null => {
  const el = (t as Element | null)?.closest?.<HTMLElement>(TARGET) ?? null;
  if (!el || el.matches(SKIP) || el.closest(SKIP)) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
};

/** Tugmadagi belgi bir marta o'z harakatini qiladi. */
export function play(el: HTMLElement): void {
  if (reduced()) return;
  el.removeAttribute('data-play');
  void el.offsetWidth; // ketma-ket bosilsa harakat boshidan boshlanadi
  el.setAttribute('data-play', '');
  window.setTimeout(() => el.removeAttribute('data-play'), PLAY_MS);
}

let point = { x: 0, y: 0 };
/** Oxirgi bosilgan joy: katta oyna shu nuqtadan ochiladi (klaviatura bilan ochilsa — ekran o'rtasidan). */
export const pressPoint = (): { x: number; y: number } => (point.x || point.y ? point : { x: window.innerWidth / 2, y: window.innerHeight / 2 });

export function installPress(): void {
  if (typeof window === 'undefined' || !('animate' in Element.prototype)) return;
  if (document.readyState === 'complete') takeOver();
  else window.addEventListener('load', takeOver, { once: true });

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      point = { x: e.clientX, y: e.clientY };
      const el = targetOf(e.target);
      if (!el) return;
      if (document.styleSheets.length !== seenSheets) takeOver(); // kech yuklangan sahifa uslublari
      const cs = getComputedStyle(el);
      if (el.tagName === 'A' && cs.display === 'inline') return; // matn ichidagi havola

      const calm = reduced();
      const rect = el.getBoundingClientRect();
      const base = parseFloat(cs.scale) || 1;
      const to = squash(rect.width, rect.height);
      const still = el.matches(STILL);
      const rest: Keyframe = calm ? { filter: 'brightness(1)' } : { scale: `${base} ${base}` };
      const pressed: Keyframe = calm ? { filter: 'brightness(.93)' } : { scale: `${base * to[0]} ${base * to[1]}` };
      const wave = !calm && !document.documentElement.classList.contains('weak') && !el.closest(NO_INK) ? ink(el, rect, cs, e.clientX, e.clientY) : null;
      const parts = still ? [] : wave ? [el, wave.box] : [el];
      const down = parts.map((p) => p.animate([rest, pressed], { duration: DOWN_MS, easing: EASE_DOWN, fill: 'forwards' }));

      const x0 = e.clientX;
      const y0 = e.clientY;
      let done = false;
      const up = () => {
        if (done) return;
        done = true;
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('blur', up);
        window.removeEventListener('tab:change', up);
        clearTimeout(hold);
        wave?.release();
        // Qaytish darhol rejalashtiriladi: bosish ortidan sahifa og'ir chizilsa ham harakat uzilmaydi.
        const wait = Math.max(0, DOWN_MS - Number(down[0]?.currentTime ?? DOWN_MS));
        parts.forEach((p, i) => {
          const back = p.animate(calm ? [pressed, rest] : wobble(to, base), { duration: calm ? 200 : UP_MS, delay: wait });
          back.onfinish = back.oncancel = () => down[i].cancel();
          if (p !== el) back.effect?.updateTiming({ fill: 'forwards' });
        });
      };
      const move = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) return up(); // aylantirish boshlandi — bosish bekor
        wave?.follow(ev.clientX, ev.clientY);
      };
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      window.addEventListener('pointermove', move, true);
      window.addEventListener('blur', up);
      window.addEventListener('tab:change', up);
      const hold = window.setTimeout(up, MAX_HOLD_MS);
    },
    { capture: true, passive: true },
  );

  // Ovoz, tebranish va belgi harakati — faqat haqiqiy bosishda (aylantirish yoki bekor qilishda emas).
  installUiSound();
  window.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted) return;
      const el = targetOf(e.target);
      if (!el) return;
      play(el);
      if (el.matches('.px-sw')) el.dataset.moved = ''; // kalit tomchisi faqat bosilgandan keyin cho'ziladi
      const kind = soundFor(el);
      if (!kind) return;
      uiSound(kind);
      haptic(kind === 'on' || kind === 'off' ? 'medium' : kind === 'tap' ? 'light' : 'select');
    },
    { capture: true, passive: true },
  );
}
