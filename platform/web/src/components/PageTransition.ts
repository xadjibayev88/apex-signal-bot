// Sahifa almashish pardasi (egasi 2026-12-20). Sahifaning o'zi siljimaydi (og'ir sahifani surish telefonda
// qaltiratardi). Uning o'rniga ustidan bitta yengil qatlam o'tadi: ekranni yopadi, tagida sahifa almashadi,
// keyin ochiladi. Faqat transform/opacity — GPU'da, qotmaydi.
export type PtKind = 'wave' | 'diag' | 'logo';
export const PT_KINDS: { id: PtKind; label: string }[] = [
  { id: 'diag', label: 'Diagonal' },
  { id: 'wave', label: "To'lqin" },
  { id: 'logo', label: 'Logo' },
];
const KEY = 'apex.pt2'; // egasi 2026-12-20: standart — diagonal
export const PT_EVENT = 'apex-pt-change';

export function getPtKind(): PtKind {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'wave' || v === 'diag' || v === 'logo') return v;
  } catch { /* xotira yopiq */ }
  return 'diag';
}
export function setPtKind(k: PtKind) {
  try { localStorage.setItem(KEY, k); } catch { /* xotira yopiq */ }
  window.dispatchEvent(new Event(PT_EVENT));
}

let tapX = window.innerWidth / 2;
let tapY = window.innerHeight - 40;
window.addEventListener('pointerdown', (e) => { tapX = e.clientX; tapY = e.clientY; }, { capture: true, passive: true });

const COVER = { wave: 330, diag: 300, logo: 360 } as const;
const TOTAL = { wave: 720, diag: 640, logo: 820 } as const;
let busy = 0;
let el: HTMLDivElement | null = null;

function layer(): HTMLDivElement {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'pt-ov';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML =
    '<div class="pt-wave"><svg viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 30 C 60 0 120 0 200 28 S 340 60 400 26 V60 H0 Z"/></svg><div class="pt-fill"></div><svg class="pt-bot" viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 30 C 60 60 120 60 200 32 S 340 0 400 34 V0 H0 Z"/></svg></div>' +
    '<div class="pt-diag"><i></i></div>' +
    '<div class="pt-logo"><b></b><img src="./apex-mark.svg?v=5" alt="" width="64" height="64"></div>';
  document.body.appendChild(el);
  return el;
}

/** swap() — sahifa almashadigan joy; parda ekranni to'liq yopgan paytda chaqiriladi. */
export function pageTransition(swap: () => void) {
  const root = document.documentElement;
  const reduce = root.getAttribute('data-motion') === 'reduce' || root.classList.contains('lite');
  if (reduce || busy) { swap(); return; }
  const kind = getPtKind();
  const ov = layer();
  if (kind === 'logo') {
    const w = window.innerWidth, h = window.innerHeight;
    const r = Math.hypot(Math.max(tapX, w - tapX), Math.max(tapY, h - tapY));
    ov.style.setProperty('--px', `${tapX}px`);
    ov.style.setProperty('--py', `${tapY}px`);
    ov.style.setProperty('--pr', String(r / 50));
  }
  ov.className = 'pt-ov';
  void ov.offsetWidth; // animatsiyani qaytadan boshlash
  ov.className = `pt-ov on pt-${kind}-run`;
  busy = window.setTimeout(() => {
    swap();
    window.setTimeout(() => {
      ov.className = 'pt-ov';
      busy = 0;
    }, TOTAL[kind] - COVER[kind]);
  }, COVER[kind]);
}
