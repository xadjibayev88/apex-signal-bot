// Onlayn / tashrif hisobi (admin dashboard'i uchun): ilova ochilganda va ko'rinib turganda har 2 daqiqada.
// Qurilma ID — brauzerdagi tasodifiy satr, shaxsiy ma'lumot emas.
import { tgInitData } from './telegram';

function deviceId(): string {
  try {
    let d = localStorage.getItem('apex.device');
    if (!d || !/^[A-Za-z0-9_-]{12,64}$/.test(d)) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      d = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('apex.device', d);
    }
    return d;
  } catch {
    return '';
  }
}

function source(): 'web' | 'app' | 'tg' {
  if (tgInitData()) return 'tg';
  const w = window as Window & { AndroidAuth?: unknown };
  if (w.AndroidAuth || matchMedia('(display-mode: standalone)').matches) return 'app';
  return 'web';
}

export function installPresence(): void {
  const device = deviceId();
  if (!device) return;
  const ping = () => {
    if (document.hidden) return;
    void fetch('./api/ping', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device, src: source() }),
      keepalive: true,
    }).catch(() => undefined);
  };
  ping();
  setInterval(ping, 120_000);
  document.addEventListener('visibilitychange', () => !document.hidden && ping());
}
