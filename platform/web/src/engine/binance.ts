// Binance ilovasini ochish. Ilova ichki sahifalarga tashqi havolani qabul qilmaydi («Bu havola ishlamaydi»),
// shuning uchun Android'da ilovaning o'zi (asosiy ekrani) ishga tushiriladi — havolasiz, faqat paket nomi bilan.
// Ilova ochilmasa (o'rnatilmagan yoki iPhone) — Binance saytidagi USDT chiqarish sahifasi ochiladi.
const PKG = 'com.binance.dev';
export const BINANCE_WEB_WITHDRAW = 'https://www.binance.com/en/my/wallet/account/main/withdrawal/crypto/USDT';

type Tg = { initData?: string; openLink?: (u: string) => void };

export function openBinance() {
  const tg = (window as unknown as { Telegram?: { WebApp?: Tg } }).Telegram?.WebApp;
  const web = () => (tg?.initData && tg.openLink ? tg.openLink(BINANCE_WEB_WITHDRAW) : window.open(BINANCE_WEB_WITHDRAW, '_blank', 'noopener'));
  // Telegram ichida sahifani hech qachon intent:// ga yo'naltirmaymiz: Telegram WebView uni tanimaydi va ilova
  // «ERR_UNKNOWN_URL_SCHEME» bilan buziladi. U yerda faqat https havola tashqarida ochiladi.
  if (tg?.initData || /; wv\)/.test(navigator.userAgent) || !/Android/i.test(navigator.userAgent)) return web();
  const launch = `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${PKG};S.browser_fallback_url=${encodeURIComponent(BINANCE_WEB_WITHDRAW)};end`;
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  try {
    location.href = launch;
  } catch {
    /* WebView intent'ni qabul qilmadi */
  }
  // 1.5 soniyada ilova ochilmagan bo'lsa (sahifa hamon ko'rinib tursa) — sayt.
  window.setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    if (!left) web();
  }, 1500);
}
