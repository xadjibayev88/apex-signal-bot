// Ovozli oyna menyudagi tomchidan chiqadi va yopilganda yana o'sha tomchiga yig'iladi (egasi 2026-12-26): yozuv va tugmalar tomchi
// tomonga tortiladi, yorug'lik ikki yon bo'ylab qaytib tushadi, oyna aylana bo'lib torayadi, tomchi esa menyudagi joyiga uchib tushib
// bir sakraydi. Harakat oyna hali ochiq turganda o'ynaladi (React uni keyin oladi), shuning uchun kadr yo'qolmaydi.
import { reducedMotion } from '../engine/reduce-motion';

const OPEN_MS = 620, FOLD_MS = 420, FOLD_WAIT_MS = 40, PARTS_MS = 230;
const EASE_FOLD = 'cubic-bezier(.52, 0, .18, 1)';
/** Tomchidek: joyidan sal oshib, qaytadi. */
const EASE_LIFT = 'cubic-bezier(.3, 1.32, .44, 1)';
const PARTS = '.vs-cards > *, .vs-words, .vs-mid > *, .vs-hint, .vs-bar > .nx-icon-btn, .vs-type, .vs-x';

export interface Spot { x: number; y: number; d: number }

/** Tomchining uyi: telefonda pastki menyu (nx/Dock.tsx), kompyuterda yon panel (nx/SideAi.tsx). */
const home = (): HTMLElement | null => Array.from(document.querySelectorAll<HTMLElement>('.dropd')).find((d) => d.offsetWidth > 0) ?? null;
/** Uyidagi tomchining joyi (menyu hozir pastga cho'kkan bo'lsa ham). */
export function dockSpot(): Spot | null {
  const drop = home(), nav = drop?.closest('.nx-dock');
  if (!drop) return null;
  const r = drop.getBoundingClientRect(), t = nav ? getComputedStyle(nav).transform : 'none';
  const down = t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 - down, d: drop.offsetWidth };
}

const center = (el: HTMLElement): Spot => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: el.offsetWidth }; };
/** Nuqtadan ekranning eng uzoq burchagigacha. */
export const reach = (x: number, y: number, w: number, h: number): number => Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
/** Oyna ochiq: menyudagi tomchi ko'rinmaydi, chunki u oynada. */
export function dropAway(on: boolean): void { if (on) document.documentElement.dataset.drop = 'away'; else delete document.documentElement.dataset.drop; }

/** Oyna ochildi: tomchi menyudagi joyidan ko'tariladi. */
export function liftDrop(root: HTMLElement): void {
  const el = root.querySelector<HTMLElement>('.vs-drop'), from = dockSpot();
  if (!el || !from || reducedMotion()) return;
  const to = center(el);
  el.animate([{ transform: `translate3d(${from.x - to.x}px, ${from.y - to.y}px, 0) scale(${from.d / to.d})` }, { transform: 'none' }], { duration: OPEN_MS, easing: EASE_LIFT });
}

/** Oynani yig'adi; harakat tugagach bajariladi. Natija — tomchi oynadan menyuga uchib tushdimi (yozish holatida u menyuda turibdi). */
export async function foldScene(root: HTMLElement): Promise<boolean> {
  const html = document.documentElement, W = window.innerWidth, H = window.innerHeight;
  if (html.dataset.over === 'ai') delete html.dataset.over; // menyu va fon shu zahoti qayta boshlaydi
  root.classList.add('fold');
  const drop = root.querySelector<HTMLElement>('.vs-drop');
  if (!drop) dropAway(false);
  if (html.classList.contains('lite')) {
    await done(root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }), 180);
    return false;
  }
  const to = dockSpot() ?? { x: W / 2, y: H - 60, d: 44 };
  const from = drop ? center(drop) : { x: W / 2, y: H - 90, d: to.d };
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(PARTS))) {
    const r = el.getBoundingClientRect();
    if (!r.height) continue;
    const dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2);
    el.animate([{ opacity: 0, transform: `translate3d(${dx * 0.36}px, ${dy * 0.36}px, 0) scale(.7)` }], { duration: PARTS_MS, delay: Math.min(1, Math.hypot(dx, dy) / H) * 50, easing: 'cubic-bezier(.4, 0, .75, .5)', fill: 'forwards' });
  }
  const timing: KeyframeAnimationOptions = { duration: FOLD_MS, delay: FOLD_WAIT_MS, easing: EASE_FOLD, fill: 'both' };
  drop?.animate([{ transform: 'none' }, { transform: `translate3d(${to.x - from.x}px, ${to.y - from.y}px, 0) scale(${to.d / from.d})` }], timing);
  if (!drop) root.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { ...timing, easing: 'linear' });
  await done(root.animate([
    { clipPath: `circle(${reach(from.x, from.y, W, H)}px at ${from.x}px ${from.y}px)` },
    { clipPath: `circle(${to.d * 0.46}px at ${to.x}px ${to.y}px)` },
  ], timing), FOLD_WAIT_MS + FOLD_MS);
  return !!drop;
}

/** Harakat tugashini kutadi; ilova orqaga o'tib harakat to'xtab qolsa ham oyna baribir yopiladi. */
const done = (a: Animation, ms: number) => Promise.race([a.finished.then(() => undefined, () => undefined), new Promise<void>((ok) => { window.setTimeout(ok, ms + 160); })]);

/** Tomchi menyuga tushdi: suvdagidek bir sakraydi. */
export function landDrop(): void {
  const b = home()?.closest<HTMLElement>('button');
  if (!b || reducedMotion()) return;
  b.dataset.land = '';
  window.setTimeout(() => { delete b.dataset.land; }, 760);
}
