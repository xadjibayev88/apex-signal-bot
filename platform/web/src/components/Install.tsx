// Ilovani telefon bosh ekraniga o'rnatish (PWA) — GoTopic'dagi kabi: Chrome/Android'da bitta tugma,
// iPhone'da Safari yo'riqnomasi. Telegram Mini App ichida va allaqachon o'rnatilgan bo'lsa ko'rinmaydi.
import { useEffect, useState } from 'react';
import { Ic } from './Icons';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: PromptEvent | null = null;
const EVENT = 'apex:install';
const fire = () => window.dispatchEvent(new Event(EVENT));

/** main.tsx'da React'dan oldin chaqiriladi — brauzer hodisasi erta keladi. */
export function installPromptCapture(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    fire();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    fire();
  });
}

const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const inTelegram = () => !!(window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => {
    const on = () => tick((n) => n + 1);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  const installed = standalone();
  return {
    installed,
    hidden: installed || inTelegram(),
    canPrompt: !!deferred && !installed,
    ios: isIos(),
    install: async () => {
      const ev = deferred;
      if (!ev) return false;
      deferred = null;
      await ev.prompt();
      const r = await ev.userChoice.catch(() => ({ outcome: 'dismissed' }));
      fire();
      return r.outcome === 'accepted';
    },
  };
}

/** Yuqori panel uchun kichik «O'rnatish» tugmasi — faqat brauzer bitta bosishda o'rnatishga ruxsat berganda. */
export function InstallPill() {
  const { canPrompt, hidden, install } = useInstall();
  if (hidden || !canPrompt) return null;
  return (
    <button type="button" className="stat install-pill" title="Ilovani o'rnatish" onClick={() => void install()}>
      <Ic name="download" size={18} /> <b>O'rnatish</b>
    </button>
  );
}

/** Profil'dagi karta: tugma yoki qo'lda o'rnatish yo'riqnomasi. */
export function InstallCard() {
  const { canPrompt, hidden, ios, install } = useInstall();
  if (hidden) return null;
  const hint = canPrompt
    ? 'Bir tugma bilan telefoningiz bosh ekraniga o‘rnatiladi'
    : ios
      ? 'Safari → Ulashish (□↑) → «Bosh ekranga qo‘shish»'
      : 'Brauzer menyusi (⋮) → «Ilovani o‘rnatish» yoki «Bosh ekranga qo‘shish»';
  return (
    <button type="button" className="panel sig-upsell install-card" onClick={() => canPrompt && void install()}>
      <span className="sig-upsell-ico install-ico"><Ic name="download" size={22} /></span>
      <span><b>Ilovani o‘rnatish</b><small>{hint}</small></span>
      {canPrompt && <Ic name="arrow" size={18} />}
    </button>
  );
}
