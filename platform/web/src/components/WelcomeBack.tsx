// Ilova qaytib ochilganda maskot sahnasi (egasi 2026-12-19): oxirgi kirishdan 20 soatdan ko'p o'tgan bo'lsa.
import { useEffect, useState } from 'react';
import { Celebrate } from './Celebrate';
import type { ZiyoVariant } from '../shared/ziyo/ZiyoMascot';

const GAP_MS = 20 * 3600 * 1000;

export function WelcomeBack({ app, variant, hidden, title, sub }: { app: string; variant: ZiyoVariant; hidden?: boolean; title?: string; sub?: (days: number) => string }) {
  const [away, setAway] = useState(0);
  useEffect(() => {
    const key = `${app}.lastOpen`;
    const now = Date.now();
    let last = 0;
    try {
      last = Number(localStorage.getItem(key) || 0);
      localStorage.setItem(key, String(now));
    } catch { /* yo'q */ }
    if (last && now - last > GAP_MS) setAway(Math.max(1, Math.round((now - last) / 86_400_000)));
    const t = window.setInterval(() => { try { localStorage.setItem(key, String(Date.now())); } catch { /* yo'q */ } }, 60_000);
    return () => clearInterval(t);
  }, [app]);
  if (!away || hidden) return null;
  return (
    <Celebrate
      kind="welcome"
      variant={variant}
      badge=""
      title={title ?? "Qaytdingizmi?! Sizni kutgan edim!"}
      sub={sub ? sub(away) : away > 1 ? `${away} kun ko‘rishmadik. Kichik qadamdan boshlaymiz — bugun 5 daqiqa yetadi.` : 'Kecha ko‘rishmadik. Bugun 5 daqiqa ajratsangiz, odatingiz uzilmaydi.'}
      cta="Boshladik!"
      onClose={() => setAway(0)}
    />
  );
}
