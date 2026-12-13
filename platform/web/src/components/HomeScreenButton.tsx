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
  const [, setPwa] = useState(!!deferred);
  // Telegram SDK sahifa ochilgandan keyin yuklanadi — shuning uchun bir necha soniya kuzatib turamiz.
  const [tgApp, setTgApp] = useState(inTelegram);
  useEffect(() => {
    const on = () => setPwa(!!deferred);
    window.addEventListener('app:installable', on);
    let n = 0;
    const t = window.setInterval(() => {
      if (inTelegram()) { setTgApp(true); clearInterval(t); }
      else if (++n > 40) clearInterval(t);
    }, 250);
    return () => { window.removeEventListener('app:installable', on); clearInterval(t); };
  }, []);
  const add = () => {
    const t = tg();
    if (tgApp) {
      if (t?.addToHomeScreen && (t.isVersionAtLeast?.('8.0') ?? false)) t.addToHomeScreen();
      else window.alert("Bosh ekranga qo'shish Telegram'ning yangi versiyasida ishlaydi. Telegram'ni yangilab, qayta urinib ko'ring.");
      return;
    }
    const e = deferred;
    if (!e) {
      // iPhone Safari va boshqa brauzerlarda o'rnatish oynasi yo'q — qo'lda qo'shish yo'li.
      window.alert(/iphone|ipad|ipod/i.test(navigator.userAgent)
        ? "Safari'da pastdagi «Ulashish» tugmasini bosing va «Bosh ekranga qo'shish» ni tanlang."
        : "Brauzer menyusini (⋮) oching va «Bosh ekranga qo'shish» yoki «Ilovani o'rnatish» ni tanlang.");
      return;
    }
    deferred = null;
    setPwa(false);
    void e.prompt();
  };
  return (
    <button type="button" className={className} onClick={add}>
      <Ic name="compass" size={18} /> Ilovani bosh ekranga qo'shish
    </button>
  );
}
