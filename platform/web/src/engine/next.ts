// Qulf paytida ochilgan sahifa (masalan botdagi «Dashboard»): server uni /?next=… bilan PIN ekraniga yuboradi (applock.py),
// to'g'ri PIN'dan keyin o'sha sahifa ochiladi. Faqat shu saytning o'z sahifasi: begona manzilga olib ketmaydi.
export function readNext(search: string, origin: string): string | null {
  const raw = new URLSearchParams(search).get('next');
  if (!raw || !raw.startsWith('/')) return null;
  try {
    const u = new URL(raw, origin);
    if (u.origin !== origin || u.pathname === '/' || u.pathname === '/logout' || u.pathname.startsWith('/api/')) return null;
    return u.pathname + u.search;
  } catch {
    return null;
  }
}
