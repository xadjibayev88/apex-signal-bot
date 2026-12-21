// Ilova qaytib ochilganda maskot sahnasi (egasi 2026-12-19): oxirgi kirishdan 20 soatdan ko'p o'tgan bo'lsa.
import { useEffect, useState } from 'react';
import { Celebrate, preloadCelebrateSounds, setCelebrateMuted } from './Celebrate';
import type { ZiyoVariant } from '../shared/ziyo/ZiyoMascot';

const GAP_MS = 20 * 3600 * 1000;

type Lost = { value: number; day: string } | null | undefined;

export function WelcomeBack({ app, variant, hidden, title, sub, lost, muted }: { app: string; variant: ZiyoVariant; hidden?: boolean; title?: string; sub?: (days: number) => string; lost?: Lost; muted?: boolean }) {
  const [away, setAway] = useState(0);
  useEffect(() => { setCelebrateMuted(!!muted); }, [muted]);
  useEffect(() => { const t = window.setTimeout(() => void preloadCelebrateSounds(), 2500); return () => clearTimeout(t); }, []);
  // Seriya uzilgani — bir uzilish uchun bir marta, «qaytdingiz» sahnasi o'rniga ko'rsatiladi.
  const [lostShow, setLostShow] = useState<Lost>(null);
  useEffect(() => {
    if (!lost) return;
    const key = `${app}.lostSeen`;
    let seen = '';
    try { seen = localStorage.getItem(key) || ''; } catch { /* yo'q */ }
    const id = `${lost.day}:${lost.value}`;
    if (seen === id) return;
    try { localStorage.setItem(key, id); } catch { /* yo'q */ }
    setLostShow(lost);
  }, [app, lost]);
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
  if (hidden) return null;
  if (lostShow) {
    return (
      <Celebrate
        kind="loss"
        variant={variant}
        badge=""
        title={`${lostShow.value} kunlik seriya uzildi`}
        sub="Hech qisi yo‘q, hamma bilan bo‘ladi. 2 kun ichida seriyani «Liga» sahifasida tiklash mumkin. Yoki bugun yangisini boshlaymiz."
        stats={[{ label: 'SERIYA', value: `${lostShow.value} kun`, color: '#FB923C' }, { label: 'TIKLASH', value: '2 kun', color: '#60A5FA' }]}
        cta="Bugun davom etaman"
        onClose={() => { setLostShow(null); setAway(0); }}
      />
    );
  }
  if (!away) return null;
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
