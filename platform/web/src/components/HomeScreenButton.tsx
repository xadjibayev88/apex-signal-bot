// «Ilovani bosh ekranga qo'shish» (Safar AI'dagi kabi): Telegram ichida — Telegram 8.0+ addToHomeScreen,
// brauzerda — o'rnatish oynasi (PWA). Ikkalasi ham bo'lmasa tugma ko'rinmaydi.
import { useEffect, useState } from 'react';
import { Ic } from './Icons';

type TgApp = { initData?: string; addToHomeScreen?: () => void; isVersionAtLeast?: (v: string) => boolean };
type InstallEvent = Event & { prompt: () => Promise<void> };

let deferred: InstallEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    window.dispatchEvent(new Event('app:installable'));
  });
}

const tg = (): TgApp | undefined => (window as unknown as { Telegram?: { WebApp?: TgApp } }).Telegram?.WebApp;
const inTelegram = () => !!tg()?.initData;

export function HomeScreenButton({ className = 'btn btn-ghost btn-lg' }: { className?: string }) {
  const [pwa, setPwa] = useState(!!deferred);
  useEffect(() => {
    const on = () => setPwa(!!deferred);
    window.addEventListener('app:installable', on);
    return () => window.removeEventListener('app:installable', on);
  }, []);
  const tgApp = inTelegram();
  if (!tgApp && !pwa) return null;
  const add = () => {
    const t = tg();
    if (tgApp) {
      if (t?.addToHomeScreen && (t.isVersionAtLeast?.('8.0') ?? false)) t.addToHomeScreen();
      else window.alert("Bosh ekranga qo'shish Telegram'ning yangi versiyasida ishlaydi. Telegram'ni yangilab, qayta urinib ko'ring.");
      return;
    }
    const e = deferred;
    deferred = null;
    setPwa(false);
    void e?.prompt();
  };
  return (
    <button type="button" className={className} onClick={add}>
      <Ic name="compass" size={18} /> Ilovani bosh ekranga qo'shish
    </button>
  );
}
