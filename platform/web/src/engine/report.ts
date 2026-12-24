// Ilovadagi ushlanmagan xatolar serverga (app/monitor.py) boradi: matn, fayl va qator. Foydalanuvchi ma'lumoti yuborilmaydi.
declare const __BUILD__: string;
const seen = new Set<string>();
const NOISE = /ResizeObserver loop|^Script error\.?$|Load failed|Failed to fetch|NetworkError|AbortError/i;

export function worth(message: string): boolean {
  if (!message || NOISE.test(message) || seen.has(message) || seen.size >= 5) return false;
  seen.add(message);
  return true;
}

function send(message: string, source = '', line = 0) {
  if (!worth(message)) return;
  void fetch('./api/client-error', {
    method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ message: message.slice(0, 300), source: source.split(/[?#]/)[0], line, build: __BUILD__ }),
  }).catch(() => undefined);
}

export function installReport(): void {
  window.addEventListener('error', (e) => send(e.message, e.filename, e.lineno));
  window.addEventListener('unhandledrejection', (e) => send(e.reason instanceof Error ? `${e.reason.name}: ${e.reason.message}` : String(e.reason)));
}
