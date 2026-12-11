// Binance ilovasini ochish: Telegram ichida tashqi havola (Android App Links Binance ilovasini ochadi),
// oddiy Android brauzerda intent:// orqali, boshqa joyda sayt.
export const BINANCE_USDT_WITHDRAW = 'https://app.binance.com/en/my/wallet/account/main/withdrawal/crypto/USDT';

export function openBinance(url = BINANCE_USDT_WITHDRAW) {
  const tg = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openLink?: (u: string) => void } } }).Telegram?.WebApp;
  if (tg?.initData && tg.openLink) return tg.openLink(url);
  if (/Android/i.test(navigator.userAgent)) {
    const path = url.replace(/^https:\/\//, '');
    location.href = `intent://${path}#Intent;scheme=https;package=com.binance.dev;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return;
  }
  window.open(url, '_blank', 'noopener');
}
