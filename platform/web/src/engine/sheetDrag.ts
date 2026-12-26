// Pastki oynalarni (bottom sheet) barmoq bilan pastga tortib yopish — butun ilova uchun bitta joyda.
// .modal-back ichidagi .sheet tepasida turib (ichki ro'yxat eng tepaga aylantirilgan bo'lsa) pastga tortilsa,
// oyna barmoq ortidan siljiydi; yetarlicha tortilsa — orqa fon bosilgandek yopiladi (har bir oynaning o'z onClose'i).
// Yopilish bitta uzluksiz harakat: oyna barmoq tezligida pastga ketadi, parda shu paytda ochiladi va sahifa oldinga qaytadi.
// Ketgan oyna belgilab qo'yiladi (`data-gone`): engine/leave.ts yopilishni ikkinchi marta o'ynatmaydi.

const SKIP = 'input[type="range"], textarea, select, .rail-track, .vh2-chars, .vh2-roles, [data-no-drag]';

const SNAP = 'transform .42s cubic-bezier(.23, 1, .32, 1)';
const OUT_MIN_MS = 150, OUT_MAX_MS = 280;
/** Oyna o'zi yopilmasa (masalan, so'rov ketyapti) shuncha kutib joyiga qaytariladi. */
const STAYED_MS = 120;
/** Harakat tugagani aytilmay qolsa ham (ilova orqaga o'tdi) oyna shundan keyin yopiladi. */
const LATE_MS = 400;

/** Qo'yib yuborilgandan keyin oyna necha ms da chiqib ketadi: barmoq tez bo'lsa — tez. */
export const outMs = (left: number, v: number): number => Math.round(Math.min(OUT_MAX_MS, Math.max(OUT_MIN_MS, (left / Math.max(0.9, v)) * 0.8)));

function scrolledParent(from: Element, stop: Element): boolean {
  for (let el: Element | null = from; el && el !== stop.parentElement; el = el.parentElement) {
    const h = el as HTMLElement;
    if (h.scrollTop > 0 && h.scrollHeight > h.clientHeight) {
      const oy = getComputedStyle(h).overflowY;
      if (oy === 'auto' || oy === 'scroll') return true;
    }
  }
  return false;
}

export function installSheetDrag(): void {
  if (typeof window === 'undefined' || !('ontouchstart' in window)) return;
  let sheet: HTMLElement | null = null;
  let back: HTMLElement | null = null;
  let y0 = 0;
  let x0 = 0;
  let dy = 0;
  let lastY = 0;
  let lastT = 0;
  let speed = 0; // px/ms, oxirgi lahzadagi
  let dragging = false;

  const reset = () => {
    sheet = null;
    back = null;
    dragging = false;
    dy = 0;
  };

  window.addEventListener(
    'touchstart',
    (e) => {
      reset();
      if (e.touches.length !== 1) return;
      const target = e.target as Element | null;
      const s = target?.closest?.('.sheet') as HTMLElement | null;
      const b = s?.parentElement;
      if (!s || !b || !b.classList.contains('modal-back') || target!.closest(SKIP)) return;
      if (scrolledParent(target!, s)) return;
      sheet = s;
      back = b;
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
    },
    { passive: true },
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (!sheet) return;
      const d = e.touches[0].clientY - y0;
      const dx = Math.abs(e.touches[0].clientX - x0);
      if (!dragging) {
        if (d < -4 || dx > Math.abs(d)) return reset(); // yuqoriga aylantirish yoki yonga surish — tegmaymiz
        if (d > 0 && e.cancelable) e.preventDefault(); // brauzer oynani o'zi ham cho'zib yubormasin
        if (d < 10) return;
        dragging = true;
        sheet.style.transition = 'none';
        sheet.style.animation = 'none';
        lastY = d;
        lastT = performance.now();
        speed = 0;
      }
      dy = Math.max(0, d - 10);
      const now = performance.now();
      if (now - lastT > 4) { speed = speed * 0.5 + ((d - lastY) / (now - lastT)) * 0.5; lastY = d; lastT = now; }
      if (e.cancelable) e.preventDefault();
      sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    },
    { passive: false },
  );

  const end = () => {
    if (!sheet || !dragging) return reset();
    const s = sheet;
    const b = back!;
    const v = performance.now() - lastT > 90 ? 0 : speed; // barmoq to'xtab turgan bo'lsa — tezlik yo'q
    const close = v > -0.2 && (dy > Math.min(140, s.offsetHeight * 0.28) || (v > 0.55 && dy > 24));
    if (!close) {
      s.style.transition = SNAP;
      s.style.transform = '';
      return reset();
    }
    const html = document.documentElement, way = s.offsetHeight + 60, ms = outMs(way - dy, v);
    const out = s.animate([{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: `translate3d(0, ${way}px, 0)` }], { duration: ms, easing: 'cubic-bezier(.25, .6, .5, 1)', fill: 'forwards' });
    b.classList.add('away');
    const only = document.querySelectorAll('body > .modal-back:not(.bye)').length < 2;
    if (only) delete html.dataset.sheet; // sahifa oyna bilan birga joyiga qaytadi
    let shut = false;
    const finish = () => { // oyna to'liq ko'rinmay qolgachgina yopiladi: sekin telefonda ham yarim yo'lda uzilmaydi
      if (shut) return;
      shut = true;
      b.dataset.gone = '1';
      b.click(); // oynaning o'z yopish mantig'i (orqa fonni bosish)
      window.setTimeout(() => {
        if (!s.isConnected) return;
        delete b.dataset.gone;
        b.classList.remove('away');
        if (only) html.dataset.sheet = '1';
        s.style.transform = '';
        out.cancel();
        s.animate([{ transform: `translate3d(0, ${way}px, 0)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.32, .72, 0, 1)' });
      }, STAYED_MS);
    };
    out.onfinish = finish;
    window.setTimeout(finish, ms + LATE_MS);
    reset();
  };
  window.addEventListener('touchend', end, { passive: true });
  window.addEventListener('touchcancel', end, { passive: true });
}
