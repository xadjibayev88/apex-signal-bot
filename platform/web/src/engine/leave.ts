// Yopilayotgan oyna birdan yo'qolib qolmaydi: React uni olib tashlagan zahoti tuguni qaytarib qo'yiladi va `.bye` sinfi bilan
// o'z yo'liga chiqib ketadi (ui/shell.css). Shu joyda oyna ochiqligi ham belgilanadi: `html[data-sheet]` — orqadagi sahifa chekinadi.
import { reducedMotion } from './reduce-motion';

const LEAVING: [string, number][] = [['.modal-back', 260], ['.px-wiz', 300], ['.nx-ai', 320], ['.vs', 300], ['.nm-cp', 320], ['.aur', 420], ['.vault', 420], ['.toast', 260]];
const SHEETS = '.modal-back:not(.bye), .px-wiz:not(.bye)';

export function installLeave(): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const html = document.documentElement;
  const mark = () => {
    const open = !!document.querySelector(`body > ${SHEETS.split(', ').join(', body > ')}`);
    if (open === (html.dataset.sheet === '1')) return;
    if (open) { html.style.setProperty('--sy', `${window.scrollY}px`); html.dataset.sheet = '1'; } else delete html.dataset.sheet;
  };
  new MutationObserver((list) => {
    for (const m of list) {
      for (const n of Array.from(m.removedNodes)) {
        if (!(n instanceof HTMLElement) || n.classList.contains('bye') || n.dataset.gone === '1' || n.isConnected) continue;
        const ms = LEAVING.find(([s]) => n.matches(s))?.[1];
        if (!ms || reducedMotion() || html.classList.contains('is-locked')) continue;
        n.dataset.gone = '1';
        n.classList.add('bye');
        n.inert = true;
        n.setAttribute('aria-hidden', 'true');
        document.body.appendChild(n);
        window.setTimeout(() => n.remove(), ms);
      }
    }
    mark();
  }).observe(document.body, { childList: true });
}
