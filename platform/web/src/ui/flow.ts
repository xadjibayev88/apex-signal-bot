// Karta ochilganda pastdagilar sakramaydi, suvdagidek suriladi: yangi joylashuv darhol qo'yiladi, ko'rinishda esa har blok eski
// joyidan yangisiga `transform` bilan oqadi (FLIP), karta o'zi pastga qarab ochiladi. Sahifa har kadrda qayta hisoblanmaydi.
import { flushSync } from 'react-dom';
import { reducedMotion } from '../engine/reduce-motion';

const EASE = 'cubic-bezier(.23, 1, .32, 1)';

export function flow(card: HTMLElement | null, commit: () => void): void {
  if (!card || reducedMotion() || !('animate' in card)) return commit();
  const after: HTMLElement[] = [];
  for (let el: HTMLElement | null = card; el && !el.matches('.page, .sheet, .content'); el = el.parentElement) {
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling) after.push(n as HTMLElement);
  }
  const seen = after.filter((n) => n.getClientRects().length).slice(0, 14);
  const was = seen.map((n) => n.getBoundingClientRect().top);
  const h0 = card.offsetHeight;
  flushSync(commit);
  const h1 = card.offsetHeight, d = h1 - h0;
  if (Math.abs(d) < 2) return;
  const ms = Math.min(520, 300 + Math.abs(d) * 0.4);
  seen.forEach((n, i) => {
    const dy = was[i] - n.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) n.animate([{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'none' }], { duration: ms, easing: EASE });
  });
  if (d > 0) {
    const r = getComputedStyle(card).borderTopLeftRadius;
    card.animate([{ clipPath: `inset(0 0 ${d}px 0 round ${r})` }, { clipPath: `inset(0 0 0 0 round ${r})` }], { duration: ms, easing: EASE });
  }
}
