// Binance ilovasini ochish. Ilova ichki sahifalarga (masalan, «Chiqarish») tashqi havolani qabul qilmaydi —
// «Bu havola ishlamaydi» xatosi chiqadi. Shuning uchun ilovaning bosh sahifasi ochiladi, manzil oldindan
// nusxalanadi va foydalanuvchi qadamlarni ekranda ko'radi.
export const BINANCE_APP = 'https://app.binance.com/';

export function openBinance() {
  const tg = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openLink?: (u: string) => void } } }).Telegram?.WebApp;
  if (tg?.initData && tg.openLink) return tg.openLink(BINANCE_APP);
  if (/Android/i.test(navigator.userAgent)) {
    location.href = `intent://app.binance.com/#Intent;scheme=https;package=com.binance.dev;S.browser_fallback_url=${encodeURIComponent(BINANCE_APP)};end`;
    return;
  }
  window.open(BINANCE_APP, '_blank', 'noopener');
}
