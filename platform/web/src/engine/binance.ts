// Binance ilovasini ochish.
// binance.com O'zbekistonda bloklangan (ERR_CONNECTION_RESET), Telegram esa intent:// havolani o'zi ocholmaydi.
// Shuning uchun Telegram'dan o'zimizning /binance.html sahifamiz tashqi brauzerda ochiladi; u sahifa
// Chrome orqali Binance ilovasini uning o'z bnc:// sxemasi bilan ochadi (oddiy LAUNCHER intent Chrome'da
// ishlamaydi — Play Market ochilib qolardi).
const PKG = 'com.binance.dev';

type Tg = { initData?: string; openLink?: (u: string, o?: { try_instant_view?: boolean }) => void };

export function openBinance(address?: string) {
  const tg = (window as unknown as { Telegram?: { WebApp?: Tg } }).Telegram?.WebApp;
  const page = `${location.origin}/binance.html${address ? `?a=${encodeURIComponent(address)}` : ''}`;
  const ua = navigator.userAgent;
  if (tg?.initData && tg.openLink) return tg.openLink(page, { try_instant_view: false });
  if (/Android/i.test(ua) && !/; wv\)/.test(ua)) {
    location.href = `intent://app.binance.com/#Intent;scheme=bnc;package=${PKG};S.browser_fallback_url=${encodeURIComponent(page)};end`;
    return;
  }
  window.open(page, '_blank', 'noopener');
}
