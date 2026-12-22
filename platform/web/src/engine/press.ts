// Bosish uslubi — butun ilova uchun bitta joyda (egasi 2026-12-21; taste-skill bosish qoidasi + Design Spells «tap ripple»).
// 1) Bosilganda element o'lchamiga qarab bir xil botadi (90ms), qo'yib yuborilganda sakramasdan qaytadi (160ms).
//    O'zining :active transform'i bor elementlar ikki marta botmasin — ularga faqat to'lqin.
// 2) Barmoq tekkan joydan yumshoq to'lqin: ilova daraxtiga tegmaydi — body'dagi alohida qatlamda, element shaklida kesiladi.
// Joylashuv o'zgarmaydi: faqat `scale`/`translate` (WAAPI) va ustki qatlam. «Harakatni kamaytirish»da — faqat rang to'qlashadi.

const TARGET = 'button, a[href], [role="button"], [role="tab"], summary';
const SKIP = 'input, textarea, select, [data-no-press], .hold-btn, .hold-btn *';
const NO_INK = '.nx-dock, nav.bottombar, .bottombar, .tabbar, nav.arail, .pin-pad, [data-no-ink]';
const EASE = 'cubic-bezier(.2, 0, 0, 1)';

/** Bosish effektining o'zi tugmani bir necha piksel suradi — shundan ko'pi haqiqiy siljish. */
const MOVED_PX = 14;
/** Qo'yib yuborish hodisasi kelmasa ham (WebView, tizim oynasi) tugma shu vaqtdan keyin o'z holiga qaytadi. */
const MAX_HOLD_MS = 1500;

let ownPress: string[] = [];

function collectOwnPress(): void {
  const out: string[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSStyleRule) {
        if (r.selectorText.includes(':active') && (r.style.transform || r.style.scale)) {
          for (const part of r.selectorText.split(',')) {
            if (!part.includes(':active')) continue;
            const base = part.replace(/:active/g, '').trim();
            if (base) out.push(base);
          }
        }
      } else if ('cssRules' in r) {
        try { walk((r as CSSGroupingRule).cssRules); } catch { /* yo'q */ }
      }
    }
  };
  for (const sh of Array.from(document.styleSheets)) {
    try { walk(sh.cssRules); } catch { /* boshqa domen jadvali */ }
  }
  ownPress = out;
}

function hasOwnPress(el: Element): boolean {
  for (const s of ownPress) {
    try { if (el.matches(s)) return true; } catch { /* yaroqsiz tanlovchi */ }
  }
  return false;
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

function inkColor(el: HTMLElement): string {
  const c = getComputedStyle(el).color;
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (!m) return 'rgba(255,255,255,.22)';
  const [r, g, b] = m[1].split(',').map((v) => parseFloat(v));
  // och matnli (to'q fonli) tugmada — oq to'lqin; to'q matnli (och fonli) joyda — ilovaning asosiy rangi
  if (r * 0.299 + g * 0.587 + b * 0.114 > 150) return `rgba(${r}, ${g}, ${b}, .22)`;
  const brand = rgb(getComputedStyle(el).getPropertyValue('--primary').trim());
  return brand ? `rgba(${brand.join(', ')}, .14)` : `rgba(${r}, ${g}, ${b}, .08)`;
}

/** Tugma ekrandan ketdimi yoki bosilgan joyidan siljidimi. */
function goneFrom(el: HTMLElement, was: DOMRect): boolean {
  if (!el.isConnected || el.closest('[hidden]')) return true;
  const r = el.getBoundingClientRect();
  const dx = Math.abs(r.left + r.width / 2 - (was.left + was.width / 2));
  const dy = Math.abs(r.top + r.height / 2 - (was.top + was.height / 2));
  return r.width === 0 || dx > MOVED_PX || dy > MOVED_PX;
}

function ink(el: HTMLElement, x: number, y: number): { fade: () => void; box: HTMLElement | null } {
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return { fade: () => {}, box: null };
  const cs = getComputedStyle(el);
  const box = document.createElement('div');
  box.className = 'tap-ink-box';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;border-radius:${cs.borderRadius};`;
  const dot = document.createElement('i');
  const r = Math.hypot(Math.max(x - rect.left, rect.right - x), Math.max(y - rect.top, rect.bottom - y));
  dot.style.cssText = `left:${x - rect.left - r}px;top:${y - rect.top - r}px;width:${r * 2}px;height:${r * 2}px;background:${inkColor(el)};`;
  box.appendChild(dot);
  document.body.appendChild(box);
  // elementning o'z bosish effekti (CSS :active) bo'lsa, qatlam uning shaklini kadrma-kadr kuzatadi;
  // tugma yo'qolsa yoki surilsa (sahifa almashdi, aylantirildi) — to'lqin eski joyda osilib qolmaydi
  const follow = () => {
    if (!box.isConnected) return;
    if (goneFrom(el, rect)) return box.remove();
    const now = getComputedStyle(el);
    box.style.transformOrigin = now.transformOrigin;
    box.style.transform = now.transform === 'none' ? '' : now.transform;
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
  const grow = dot.animate([{ transform: 'scale(.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: EASE, fill: 'forwards' });
  let gone = false;
  const fade = () => {
    if (gone) return;
    gone = true;
    const left = Math.max(0, 140 - (grow.currentTime as number || 0));
    window.setTimeout(() => {
      dot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => box.remove();
    }, left);
  };
  return { fade, box };
}

function depth(el: HTMLElement): { s: number; y: number } {
  const r = el.getBoundingClientRect();
  if (r.width < 64 && r.height < 64) return { s: 0.92, y: 0 };
  if (r.width > 260 || r.height > 96) return { s: 0.985, y: 1 };
  return { s: 0.965, y: 1 };
}

export function installPress(): void {
  if (typeof window === 'undefined' || !('animate' in Element.prototype)) return;
  const ready = () => collectOwnPress();
  if (document.readyState === 'complete') ready();
  else window.addEventListener('load', ready, { once: true });
  window.setTimeout(ready, 2500); // kech yuklangan uslublar ham hisobga olinsin

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const t = e.target as Element | null;
      const el = t?.closest<HTMLElement>(TARGET);
      if (!el || el.matches(SKIP) || el.closest(SKIP)) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') return; // matn ichidagi havola

      const calm = reduced();
      const own = hasOwnPress(el);
      let down: Animation | null = null;
      let pressed: Keyframe = {};
      let rest: Keyframe = {};
      if (calm) {
        rest = { filter: 'brightness(1)' };
        pressed = { filter: 'brightness(.93)' };
      } else if (!own) {
        const d = depth(el);
        rest = { scale: '1', translate: '0 0' };
        pressed = { scale: String(d.s), translate: `0 ${d.y}px` };
      }
      if (calm || !own) down = el.animate([rest, pressed], { duration: calm ? 60 : 90, easing: EASE, fill: 'forwards' });
      const lite = document.documentElement.classList.contains('lite');
      const { fade, box } = !calm && !lite && !el.closest(NO_INK) ? ink(el, e.clientX, e.clientY) : { fade: () => {}, box: null };
      // to'lqin qatlami tugma bilan birga botadi — chetlari chiqib qolmasin
      if (box && !calm && !own) box.animate([rest, pressed], { duration: 90, easing: EASE, fill: 'forwards' });

      const x0 = e.clientX;
      const y0 = e.clientY;
      const up = () => {
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('blur', up);
        window.removeEventListener('tab:change', up);
        clearTimeout(hold);
        fade();
        if (down) {
          const back = el.animate([pressed, rest], { duration: calm ? 120 : 160, easing: EASE });
          if (box && !calm) box.animate([pressed, rest], { duration: 160, easing: EASE, fill: 'forwards' });
          down.cancel();
          down = null;
          back.onfinish = () => back.cancel();
        }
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
}
