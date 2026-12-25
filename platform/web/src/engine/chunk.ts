// Yangi versiya chiqqanda ochiq turgan ilova eski sahifa faylini so'raydi va u serverda bo'lmaydi.
// Shunda ilova bir marta o'zi yangilanadi: foydalanuvchi bo'sh sahifa yoki xato ko'rmaydi.
const KEY = 'chunk.reload';
const GAP = 60_000;

export const isStaleChunk = (e: unknown): boolean =>
  /dynamically imported module|importing a module script failed|unable to preload css|chunkloaderror/i.test(String((e as Error | null)?.message ?? e));

/** Qayta yuklash boshlangan bo'lsa true. Internet yo'q bo'lsa yoki 1 daqiqa ichida bir marta yangilangan bo'lsa — false (xato oynasi chiqadi). */
export function reloadIfStale(e: unknown, now = Date.now(), reload = () => location.reload()): boolean {
  if (!isStaleChunk(e) || navigator.onLine === false) return false;
  try {
    if (now - Number(sessionStorage.getItem(KEY) ?? 0) < GAP) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch { return false; }
  reload();
  return true;
}
