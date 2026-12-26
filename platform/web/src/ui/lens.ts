// Haqiqiy linza: shisha chetidagi yorug'lik sinishi elementning o'z shakli bo'yicha hisoblanadi.
// backdrop-filter ichida SVG filtr ishlatiladi (feImage → feDisplacementMap), u faqat Chromium'da bor; boshqa joyda
// CSS'dagi oddiy xiralik qoladi. Filtr bir marta quriladi va shu o'lchamdagi hamma elementga umumiy.
// Ulash: ref={useLens()}, CSS'da `backdrop-filter: blur(…) var(--lens,)`.
import { useCallback, useRef } from 'react';

const BEZEL = 20;
const POWER = 58;
const made = new Map<string, string>();
let defs: SVGDefsElement | null = null;

/** Brauzer backdrop-filter ichida SVG filtrni qo'llaydimi (faqat Chromium). */
export function lensSupported(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod|CriOS|FxiOS|Firefox\//.test(ua) || !/Chrome\/|Chromium\/|Edg\//.test(ua)) return false;
  const css = window.CSS;
  return !!css?.supports && (css.supports('backdrop-filter', 'url(#a)') || css.supports('-webkit-backdrop-filter', 'url(#a)'));
}

/** Siljish xaritasi (RGBA): R — gorizontal, G — vertikal, 128 — o'zgarishsiz. Kuch chetda eng katta, ichkarida nol. */
export function lensMap(w: number, h: number, radius: number, bezel = BEZEL): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const r = Math.min(radius, w / 2, h / 2), bz = Math.min(bezel, h * 0.36);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5 - w / 2, cy = y + 0.5 - h / 2;
      const qx = Math.abs(cx) - (w / 2 - r), qy = Math.abs(cy) - (h / 2 - r);
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      let nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { nx = qx / out; ny = qy / out; } else if (qx > qy) nx = 1; else ny = 1;
      const dist = qx > 0 || qy > 0 ? r - out : r - Math.max(qx, qy);
      const t = Math.max(0, 1 - Math.max(0, dist) / bz);
      const m = 1 - Math.sqrt(1 - t * t); // dumaloq faska: yorug'lik eng chetda keskin sinadi
      const i = (y * w + x) * 4;
      px[i] = 128 - nx * Math.sign(cx) * m * 127;
      px[i + 1] = 128 - ny * Math.sign(cy) * m * 127;
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  return px;
}

function filterFor(w: number, h: number, r: number): string | null {
  const key = `${w}x${h}x${Math.round(r)}`;
  const had = made.get(key);
  if (had) return had;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.putImageData(new ImageData(lensMap(w, h, r), w, h), 0, 0);
  if (!defs) {
    document.body.insertAdjacentHTML('beforeend', '<svg class="svg-defs" aria-hidden="true" focusable="false"><defs></defs></svg>');
    defs = document.body.lastElementChild!.firstElementChild as SVGDefsElement;
  }
  const id = `linza-${made.size + 1}`;
  defs.insertAdjacentHTML('beforeend',
    `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">`
    + `<feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="m" scale="${POWER}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
  made.set(key, id);
  return id;
}

/** Elementga linza o'rnatadi; o'lchami o'zgarsa yangilaydi. Qaytgan funksiya kuzatuvni to'xtatadi. */
export function lens(el: HTMLElement): () => void {
  if (!lensSupported() || document.documentElement.classList.contains('lite')) return () => undefined;
  let was = '';
  let timer = 0;
  const build = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 24 || h < 24 || was === `${w}x${h}`) return;
    was = `${w}x${h}`;
    const id = filterFor(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
    if (id) el.style.setProperty('--lens', `url(#${id})`);
  };
  build();
  const ro = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(build, was ? 220 : 0); });
  ro.observe(el);
  return () => { clearTimeout(timer); ro.disconnect(); };
}

export function useLens<T extends HTMLElement>(): (el: T | null) => void {
  const off = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => { off.current?.(); off.current = el ? lens(el) : null; }, []);
}
