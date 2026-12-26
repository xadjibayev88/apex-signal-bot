// Dizayn — «Aurora shisha» (egasi 2026-12-26), hammasi ui/ papkasida. Tartib muhim: asos → material → boshqaruvlar → ekranlar → keng ekran.
// Shrift (Onest) ilovaning o'zidan beriladi: foydalanuvchi IP'si Google'ga ketmaydi (ui/tokens.css).
import './ui/tokens.css';
import './ui/base.css';
import './ui/glass.css';
import './ui/controls.css';
import './ui/shell.css';
import './ui/icons.css';
import './ui/home.css';
import './ui/signals.css';
import './ui/wallet.css';
import './ui/stats.css';
import './ui/market.css';
import './ui/profile.css';
import './ui/auth.css';
import './ui/pin.css';
import './ui/ai.css';
import './ui/wizard.css';
import './ui/wide.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './state/store';
import { AccountProvider } from './state/account';
import { AppLockGate } from './components/AppLockGate';
import { Wall } from './ui/Wall';
import { installSheetDrag } from './engine/sheetDrag';
import { installLiveTick } from './engine/liveTick';
import { installLeave } from './engine/leave';
import { installLite } from './engine/lite';
import { installPress } from './engine/press';
import { initTheme } from './engine/theme';
import { initI18n, settleLang } from './i18n';
import { installPromptCapture } from './components/Install';
import { installPresence } from './engine/presence';
import { applyLaunch } from './engine/launch';
import { installReport } from './engine/report';
import { initMotionPref } from './engine/reduce-motion';

installReport();
applyLaunch();
settleLang(); // eng birinchi: quyidagi install* lar xotiraga yozib, «avval kirgan» belgisini chalg'itmasin

// Har bo'lim tepadan ochiladi: brauzer eski skroll joyini tiklasa, sahifa sal pastda qolib «tortib yangilash» ishlamasdi.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

installPress();

initMotionPref();

initTheme();
installPromptCapture();
installSheetDrag();
installLeave();
installLiveTick();
installPresence();

installLite();

void initI18n().catch(() => undefined).then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <AccountProvider>
        <Wall />
        <AppLockGate>
          <App />
        </AppLockGate>
      </AccountProvider>
    </StoreProvider>
  </StrictMode>,
));

declare const __BUILD__: string;

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // Versiya sw.js manzilida — har build'da yangi service worker o'rnatiladi va eski kesh o'chadi.
    navigator.serviceWorker.register(`./sw.js?v=${__BUILD__}`).catch(() => undefined);
  });
  // Eslatma: yangi service worker boshqaruvni olganda sahifani QAYTA YUKLAMAYMIZ — sahifa (index.html) har doim
  // tarmoqdan yangi olinadi, ya'ni allaqachon yangi versiyada. Avval bu yerdagi reload birinchi kirishda va har
  // deploydan keyin ilovani ikki marta ochardi (PIN ekrani ikki marta chiqardi).
}

// Yangi versiya chiqdimi? Ochilganda, ekranga qaytganda va har 5 daqiqada tekshiriladi.
if (import.meta.env.PROD) {
  let checking = false;
  const check = async () => {
    if (checking || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      const v = (await r.json()) as { build?: string };
      if (v.build && v.build !== __BUILD__) {
        // Dars yoki suhbat o'rtasida bo'lmasa — darhol yangilaymiz.
        // PIN ekrani ochiq bo'lsa ham kutamiz — aks holda qulf ekrani ikki marta chiqadi.
        const busy = document.querySelector('.vault, .modal-back:not(.bye), .nx-ai:not(.bye), .vs:not(.bye), .px-wiz:not(.bye)');
        if (busy) {
          // PIN yoki oyna yopilishi bilan darhol yangilanadi (avval 5 daqiqagacha eski versiya qolardi).
          setTimeout(() => { checking = false; void check(); }, 2500);
        } else {
          const reg = await navigator.serviceWorker?.getRegistration();
          await reg?.update().catch(() => undefined);
          const w = (window as Window & { Telegram?: { WebApp?: { isActive?: boolean } } }).Telegram?.WebApp;
          // Kutish paytida chiqib ketgan yoki qulflangan bo'lsa — yangilash keyingi safarga (qulf chetlab o'tilmasin)
          if (document.visibilityState !== 'visible' || w?.isActive === false || document.querySelector('.vault, .modal-back:not(.bye), .nx-ai:not(.bye), .vs:not(.bye), .px-wiz:not(.bye)')) return;
          try { sessionStorage.setItem('apex.reload', String(Date.now())); } catch { /* bloklangan */ }   // o'zimiz yangiladik — PIN ikkinchi marta so'ralmasin
          location.reload();
        }
      }
    } catch {
      /* internet yo'q — keyinroq */
    } finally {
      checking = false;
    }
  };
  window.addEventListener('load', () => setTimeout(check, 1500));
  document.addEventListener('visibilitychange', check);
  setInterval(check, 5 * 60_000);
}
