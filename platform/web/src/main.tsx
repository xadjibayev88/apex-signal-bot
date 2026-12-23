// Shriftlar ilovaning o'zidan beriladi (GDPR: foydalanuvchi IP'si Google'ga ketmaydi).
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
// «Aurora Obscura» (2026-12-21): katta raqamlar va sarlavhalar uchun Unbounded.
import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './state/store';
import { AccountProvider } from './state/account';
import { AppLockGate } from './components/AppLockGate';
import { IconDefs } from './components/Icons';
import { installSheetDrag } from './engine/sheetDrag';
import { installLiveTick } from './engine/liveTick';
import './styles.css';
import './apex.css';
// Safar AI «Aurora» dizayni — oxirida yuklanadi (egasi 2026-12-13).
import './theme-aurora.css';
import './theme-b.css';
import './entry-fx.css';
import './screens/login-zap.css';
import './win-motion.css';
import './fx-ui.css';
import './fx-60.css';
import './page-transition.css'; // o'tish o'chiq: faqat sahifa animatsiyalarini bekor qiladi
import './perf.css';
import './reduce-motion.css';
import './taste-pass.css';
import './spells.css';
import './press.css';
import './obscura.css';
import '@fontsource-variable/geist';
import './nx/nx.css'; // «Aurora Obscura» — eng oxirida (egasi 2026-12-21)
import './nx/premium.css'; // premium qatlam: tipografika, material, portfel, strategiya, sozlama ustasi (egasi 2026-12-22)
import './nx/openui.css';
import './nx/scene3d.css';
import './nx/vault.css'; // PIN «Seyf» va biometriya
import './nx/light.css'; // yorug' ko'rinish ranglari — eng oxirida (egasi 2026-12-22)
import './nx/page.css'; // sahifa o'tishi
import './nx/refresh.css'; // tortib yangilash kapsulasi
import './nx/auth.css'; // kirish oynasi (egasi 2026-12-23)
import './nx/polish.css'; // sayqal: menyu, bosh karta, bo'sh holatlar (egasi 2026-12-23)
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
installLiveTick();
installPresence();

// Yengil rejim: sekin qurilmalarda (kam xotira/protsessor) shisha blur o'chiriladi — ilova qotmaydi.
try {
  const saved = localStorage.getItem('salut.lite');
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = (nav.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3;
  // Android ilova (WebView) ichida doim yengil rejim: WebView blur va cheksiz animatsiyalarni sekin chizadi.
  const w = window as Window & { AndroidAuth?: unknown; AndroidAdMob?: unknown };
  // Telegram ham Android WebView'da ochiladi ("; wv)"), lekin u yerda animatsiyalar kerak (egasi 2026-12-20) — faqat bizning APK.
  const inApp = !!w.AndroidAuth || !!w.AndroidAdMob;
  if (inApp) document.documentElement.classList.add('app');
  // «Yengil rejim» tugmasi olib tashlandi (2026-12-11): faqat ilova ichida yoki juda zaif qurilmada avtomatik.
  void saved;
  if (inApp || weak) document.documentElement.classList.add('lite');
} catch {
  /* e'tiborsiz */
}

void initI18n().catch(() => undefined).then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <AccountProvider>
        <IconDefs />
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
        const busy = document.querySelector('.vault, .modal-back, .nx-ai');
        if (busy) {
          // PIN yoki oyna yopilishi bilan darhol yangilanadi (avval 5 daqiqagacha eski versiya qolardi).
          setTimeout(() => { checking = false; void check(); }, 2500);
        } else {
          const reg = await navigator.serviceWorker?.getRegistration();
          await reg?.update().catch(() => undefined);
          const w = (window as Window & { Telegram?: { WebApp?: { isActive?: boolean } } }).Telegram?.WebApp;
          // Kutish paytida chiqib ketgan yoki qulflangan bo'lsa — yangilash keyingi safarga (qulf chetlab o'tilmasin)
          if (document.visibilityState !== 'visible' || w?.isActive === false || document.querySelector('.vault, .modal-back, .nx-ai')) return;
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
