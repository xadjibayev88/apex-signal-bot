// Bitta tanganing jonli narxi (Binance Futures): sahifa ochiq turganda 4 soniyada bir. Futures'da yo'q tanga — so'rov to'xtaydi.
import { useEffect, useState } from 'react';

export function useLivePrice(sym: string, every = 4000): number | null {
  const [p, setP] = useState<number | null>(null);
  useEffect(() => {
    let on = true, t = 0;
    setP(null);
    const stop = () => { on = false; clearInterval(t); };
    const load = () => document.visibilityState === 'visible' && fetch(`./api/price/${encodeURIComponent(sym.toUpperCase())}USDT`, { credentials: 'include' })
      .then(async (r) => { if (!r.ok) return stop(); const v = Number((await r.json()).price); if (on && v > 0) setP(v); })
      .catch(() => {}); // aloqa uzilsa keyingi urinishda davom etadi
    void load();
    t = window.setInterval(load, every);
    return stop;
  }, [sym, every]);
  return p;
}
