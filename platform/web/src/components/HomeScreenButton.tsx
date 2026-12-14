// «Ilovani bosh ekranga qo'shish» (Safar AI'dagi kabi): Telegram ichida — Telegram 8.0+ addToHomeScreen,
// brauzerda — o'rnatish oynasi (PWA). Ikkalasi ham bo'lmasa tugma ko'rinmaydi.
import { useEffect, useState } from 'react';
import { Ic } from './Icons';

type TgApp = {
  initData?: string; version?: string; platform?: string;
  addToHomeScreen?: () => void; isVersionAtLeast?: (v: string) => boolean;
  checkHomeScreenStatus?: (cb: (status: string) => void) => void;
  showAlert?: (msg: string) => void; onEvent?: (e: string, cb: () => void) => void;
};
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
const inTelegram = () => {
  const w = window as unknown as { __tgInitData?: string; TelegramWebviewProxy?: unknown };
  return !!tg() && (!!tg()?.initData || !!w.__tgInitData || !!w.TelegramWebviewProxy);
};

/** Telegram ilovasiga to'g'ridan-to'g'ri buyruq (Android/iOS — TelegramWebviewProxy, Telegram Web — iframe). */
function postToTelegram(type: string, data = ''): boolean {
  const w = window as unknown as { TelegramWebviewProxy?: { postEvent: (t: string, d: string) => void }; external?: { notify?: (s: string) => void } };
  try {
    if (w.TelegramWebviewProxy?.postEvent) { w.TelegramWebviewProxy.postEvent(type, data); return true; }
    if (w.external && 'notify' in w.external && typeof w.external.notify === 'function') { w.external.notify(JSON.stringify({ eventType: type, eventData: data })); return true; }
    if (window.parent !== window) { window.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), '*'); return true; }
  } catch { /* yo'q */ }
  return false;
}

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
  useEffect(() => {
    if (!tgApp) return;
    const t = tg();
    t?.onEvent?.('homeScreenAdded', () => t.showAlert?.("Ilova bosh ekranga qo'shildi ✅"));
  }, [tgApp]);
  const add = () => {
    const t = tg();
    if (tgApp && t) {
      const say = (m: string) => (t.showAlert ? t.showAlert(m) : window.alert(m));
      const sdkOk = !!t.addToHomeScreen && (t.isVersionAtLeast?.('8.0') ?? false);
      const run = () => {
        if (sdkOk) {
          try { t.addToHomeScreen!(); return; } catch { /* pastdagi to'g'ridan-to'g'ri yo'l */ }
        }
        // Telegram skripti versiyani aniqlay olmagan bo'lsa ham — buyruq Telegram'ga to'g'ridan-to'g'ri yuboriladi.
        if (!postToTelegram('web_app_add_to_home_screen')) {
          say(`Bosh ekranga qo'shish Telegram 8.0 va undan yangi versiyada ishlaydi (sizda: ${t.version ?? "noma'lum"}). Telegram'ni yangilab, qayta urinib ko'ring.`);
        }
      };
      if (t.checkHomeScreenStatus) {
        // Ba'zi Telegram ilovalari holatni qaytarmaydi — 800 ms ichida javob bo'lmasa, baribir qo'shamiz.
        let done = false;
        const fallback = window.setTimeout(() => { if (!done) { done = true; run(); } }, 800);
        t.checkHomeScreenStatus((st) => {
          if (done) return;
          done = true;
          clearTimeout(fallback);
          if (st === 'added') say("Ilova allaqachon bosh ekranda ✅");
          else run();
        });
      } else run();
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
