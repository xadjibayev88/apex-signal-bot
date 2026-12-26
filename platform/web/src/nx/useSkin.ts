import { useEffect, useState } from 'react';
import { SKIN_EVENT, currentSkin, type Skin } from '../engine/theme';

/** Kunduzgi yoki tungi ko'rinish; almashganda qayta chizadi. */
export function useSkin(): Skin {
  const [s, set] = useState<Skin>(currentSkin);
  useEffect(() => {
    const on = () => set(currentSkin());
    window.addEventListener(SKIN_EVENT, on);
    return () => window.removeEventListener(SKIN_EVENT, on);
  }, []);
  return s;
}
