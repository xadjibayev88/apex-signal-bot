// Birinchi ekran chiqmaguncha hali kerak bo'lmagan narsa (tovushlar, boshqa sahifalar) tarmoqni va protsessorni band qilmasin.
const SETTLE_MS = 700;   // ilova ochilgach harakatlar tinchiydi
const POLL_MS = 250;
const LIMIT_MS = 8000;   // rasm kelmay qolsa ham shundan ortiq kutilmaydi

let calm: Promise<void> | null = null;

/** `fn` birinchi ekran chizilib, rasmlari kelgach ishlaydi; foydalanuvchi ekranga tegsa — darhol. */
export function whenCalm(fn: () => void): void {
  if (typeof document === 'undefined') return;
  void (calm ??= firstScreen()).then(fn);
}

function firstScreen(): Promise<void> {
  const html = document.documentElement;
  const waiting = () => !html.dataset.on || [...document.images].some((i) => !i.complete && i.loading !== 'lazy'); // data-on — index.html: kirish sahnasi ketdi
  return new Promise((resolve) => {
    let timer = 0;
    const done = () => { window.clearTimeout(timer); window.clearTimeout(limit); window.removeEventListener('pointerdown', done, true); resolve(); };
    const look = () => { timer = waiting() ? window.setTimeout(look, POLL_MS) : window.setTimeout(done, SETTLE_MS); };
    const limit = window.setTimeout(done, LIMIT_MS);
    window.addEventListener('pointerdown', done, true);
    look();
  });
}
