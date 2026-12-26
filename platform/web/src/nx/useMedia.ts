// Ekran sharti (kenglik, yotiqlik): o'zgarsa komponent qayta chiziladi.
import { useSyncExternalStore } from 'react';

export function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}
