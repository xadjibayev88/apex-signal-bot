// Ilovaning o'z savol oynasi va qisqa xabari (brauzerning kulrang oynasi o'rniga). React'siz: istalgan joydan chaqiriladi.
import { tr } from '../i18n';

function box(message: string, buttons: { label: string; kind: string; value: boolean }[]): Promise<boolean> {
  return new Promise((done) => {
    const back = document.createElement('div');
    back.className = 'modal-back ask';
    const id = `savol-${Date.now()}`;
    back.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="${id}"><p id="${id}"></p><div class="dlg-b"></div></div>`;
    back.querySelector('p')!.textContent = message;
    const row = back.querySelector('.dlg-b')!;
    const last = document.activeElement as HTMLElement | null;
    const close = (v: boolean) => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('apex:back', onBack, true);
      back.remove();
      last?.focus?.({ preventScroll: true });
      done(v);
    };
    const els = buttons.map((b) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `nx-btn ${b.kind}`;
      el.textContent = b.label;
      el.onclick = () => close(b.value);
      row.appendChild(el);
      return el;
    });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
      if (e.key !== 'Tab') return;
      e.preventDefault();
      els[(els.indexOf(document.activeElement as HTMLButtonElement) + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
    };
    const onBack = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); close(false); };
    back.onclick = (e) => { if (e.target === back) close(false); };
    window.addEventListener('keydown', key, true);
    window.addEventListener('apex:back', onBack, true);
    document.body.appendChild(back);
    els[els.length - 1].focus({ preventScroll: true });
  });
}

/** «Ha» yoki «Yo'q». Xavfli amalda tasdiq tugmasi qizil shisha bo'ladi. */
export const askGlass = (message: string, danger = true): Promise<boolean> =>
  box(message, [{ label: tr("Yo'q"), kind: 'ghost', value: false }, { label: tr('Ha'), kind: danger ? 'danger' : '', value: true }]);

/** Qisqa xabar: tepadan tushadi, o'zi ketadi (chiqish harakati — engine/leave.ts), bosilsa darhol yopiladi. */
export function sayGlass(message: string, ms = 5200): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.appendChild(document.createElement('span')).textContent = message;
  const go = () => el.remove(), t = window.setTimeout(go, ms);
  el.onclick = () => { clearTimeout(t); go(); };
  document.body.appendChild(el);
}

export const tellGlass = (message: string): Promise<void> => box(message, [{ label: tr('Tushunarli'), kind: '', value: true }]).then(() => undefined);
