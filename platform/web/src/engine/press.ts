// Bosish uslubi — butun ilova uchun bitta joyda (egasi 2026-12-21, 2026-12-23: «smooth emas, effekt yo'q»).
// 1) Barmoq tekkan zahoti element botadi (90 ms), qo'yib yuborilganda sakramasdan, silliq qaytadi (280 ms).
//    Juda tez bosilsa ham to'liq botib qaytadi. Hammasi WAAPI `scale` — sahifa og'ir ishlayotganda ham kadr tashlamaydi.
// 2) CSS'dagi eski `:active { transform }` qoidalari olib tashlanadi: Android'da ular 100 ms kech ishlab, uzilib qaytardi.
// 3) Barmoq tekkan joydan yumshoq to'lqin: body'dagi alohida qatlamda, element shaklida kesiladi.
// 4) Bosilganda (aylantirishda emas) — turiga mos ovoz (engine/uisound.ts) va yengil tebranish.
// «Harakatni kamaytirish»da — faqat rang to'qlashadi.
import { haptic } from './tgui';
import { installUiSound, soundFor, uiSound } from './uisound';

const TARGET = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="checkbox"], summary';
const SKIP = 'input, textarea, select, [data-no-press], .hold-btn, .hold-btn *';
const NO_INK = '.nx-dock, nav.bottombar, .bottombar, .tabbar, nav.arail, .pin-pad, .px-sw, [data-no-ink]';
const EASE_DOWN = 'cubic-bezier(.2, 0, 0, 1)';
const EASE_UP = 'cubic-bezier(.16, 1, .3, 1)';
const DOWN_MS = 90;
const UP_MS = 280;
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

function rgb(v: string): number[] | null {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (h) {
    const x = h[1].length === 3 ? h[1].split('').map((c) => c + c).join('') : h[1];
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  }
  const m = /rgba?\(([^)]+)\)/.exec(v);
  return m ? m[1].split(',').slice(0, 3).map((n) => parseFloat(n)) : null;
}

function inkColor(cs: CSSStyleDeclaration): string {
  const m = /rgba?\(([^)]+)\)/.exec(cs.color);
  if (!m) return 'rgba(255,255,255,.22)';
  const [r, g, b] = m[1].split(',').map((v) => parseFloat(v));
  // och matnli (to'q fonli) tugmada — oq to'lqin; to'q matnli (och fonli) joyda — ilovaning asosiy rangi
  if (r * 0.299 + g * 0.587 + b * 0.114 > 150) return `rgba(${r}, ${g}, ${b}, .24)`;
  const brand = rgb(cs.getPropertyValue('--primary').trim());
  return brand ? `rgba(${brand.join(', ')}, .16)` : `rgba(${r}, ${g}, ${b}, .08)`;
}

/** Tugma ekrandan ketdimi yoki bosilgan joyidan siljidimi. */
function goneFrom(el: HTMLElement, was: DOMRect): boolean {
  if (!el.isConnected || el.closest('[hidden]')) return true;
  const r = el.getBoundingClientRect();
  const dx = Math.abs(r.left + r.width / 2 - (was.left + was.width / 2));
  const dy = Math.abs(r.top + r.height / 2 - (was.top + was.height / 2));
  return r.width === 0 || dx > MOVED_PX || dy > MOVED_PX;
}

interface Ink { box: HTMLElement; fade: () => void }

function ink(el: HTMLElement, rect: DOMRect, cs: CSSStyleDeclaration, x: number, y: number): Ink | null {
  if (rect.width < 8 || rect.height < 8) return null;
  const box = document.createElement('div');
  box.className = 'tap-ink-box';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;border-radius:${cs.borderRadius};`;
  const dot = document.createElement('i');
  const r = Math.hypot(Math.max(x - rect.left, rect.right - x), Math.max(y - rect.top, rect.bottom - y));
  dot.style.cssText = `left:${x - rect.left - r}px;top:${y - rect.top - r}px;width:${r * 2}px;height:${r * 2}px;background:${inkColor(cs)};`;
  box.appendChild(dot);
  document.body.appendChild(box);
  const grow = dot.animate([{ transform: 'scale(.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: EASE_DOWN, fill: 'forwards' });
  let gone = false;
  const fade = () => {
    if (gone) return;
    gone = true;
    dot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: Math.max(0, 160 - Number(grow.currentTime ?? 0)), easing: 'ease-out', fill: 'forwards' }).onfinish = () => box.remove();
    // Sahifa almashdi yoki tugma surildi — to'lqin eski joyda osilib qolmaydi.
    for (const ms of [40, 120]) window.setTimeout(() => box.isConnected && goneFrom(el, rect) && box.remove(), ms);
  };
  return { box, fade };
}

/** Kichik belgi ko'proq, keng karta kamroq botadi (MOTION.md: tugma 0.95). */
function depth(r: DOMRect): number {
  if (r.width < 64 && r.height < 64) return 0.9;
  return r.width > 260 && r.height > 76 ? 0.97 : 0.95;
}

const targetOf = (t: EventTarget | null): HTMLElement | null => {
  const el = (t as Element | null)?.closest?.<HTMLElement>(TARGET) ?? null;
  if (!el || el.matches(SKIP) || el.closest(SKIP)) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
};

export function installPress(): void {
  if (typeof window === 'undefined' || !('animate' in Element.prototype)) return;
  if (document.readyState === 'complete') takeOver();
  else window.addEventListener('load', takeOver, { once: true });

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const el = targetOf(e.target);
      if (!el) return;
      if (document.styleSheets.length !== seenSheets) takeOver(); // kech yuklangan sahifa uslublari
      const cs = getComputedStyle(el);
      if (el.tagName === 'A' && cs.display === 'inline') return; // matn ichidagi havola

      const calm = reduced();
      const rect = el.getBoundingClientRect();
      const base = parseFloat(cs.scale) || 1;
      const rest: Keyframe = calm ? { filter: 'brightness(1)' } : { scale: String(base) };
      const pressed: Keyframe = calm ? { filter: 'brightness(.93)' } : { scale: String(base * depth(rect)) };
      const wave = !calm && !document.documentElement.classList.contains('weak') && !el.closest(NO_INK) ? ink(el, rect, cs, e.clientX, e.clientY) : null;
      const parts = wave ? [el, wave.box] : [el];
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
        wave?.fade();
        // Qaytish darhol rejalashtiriladi: bosish ortidan sahifa og'ir chizilsa ham harakat uzilmaydi.
        const wait = Math.max(0, DOWN_MS - Number(down[0].currentTime ?? DOWN_MS));
        parts.forEach((p, i) => {
          const back = p.animate([pressed, rest], { duration: UP_MS, delay: wait, easing: EASE_UP });
          back.onfinish = back.oncancel = () => down[i].cancel();
          if (p !== el) back.effect?.updateTiming({ fill: 'forwards' });
        });
      };
      const move = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) up(); // aylantirish boshlandi — bosish bekor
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

  // Ovoz va tebranish — faqat haqiqiy bosishda (aylantirish yoki bekor qilishda emas).
  installUiSound();
  window.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted) return;
      const el = targetOf(e.target);
      const kind = el && soundFor(el);
      if (!kind) return;
      uiSound(kind);
      haptic(kind === 'on' || kind === 'off' ? 'medium' : kind === 'tap' ? 'light' : 'select');
    },
    { capture: true, passive: true },
  );
}
