/* Telegram Mini App: ilova bot ichida ochilganda o'z ilovadek ko'rinadi va avtomatik kiradi */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('tg')) return;
  const s = document.createElement('script');
  s.src = 'https://telegram.org/js/telegram-web-app.js';
  s.onload = async () => {
    const w = window.Telegram && Telegram.WebApp; if (!w) return;
    try {
      w.ready(); w.expand();
      const dark = root.dataset.theme !== 'light';
      w.setHeaderColor && w.setHeaderColor(dark ? '#0A0A14' : '#F4F5FA');
      w.setBackgroundColor && w.setBackgroundColor(dark ? '#0A0A14' : '#F4F5FA');
      w.setBottomBarColor && w.setBottomBarColor(dark ? '#0A0A14' : '#F4F5FA');
      w.disableVerticalSwipes && w.disableVerticalSwipes();
      // ichki sahifalarda Telegram'ning "Orqaga" tugmasi
      const top = ['/', '/signals', '/markets', '/chart', '/dashboard', '/premium', '/login', '/signup'];
      let backBound = false;
      window.apexTgRoute = () => {
        if (!w.BackButton) return;
        if (top.includes(location.pathname)) w.BackButton.hide();
        else {
          w.BackButton.show();
          if (!backBound) { backBound = true; w.BackButton.onClick(() => history.length > 1 ? history.back() : (location.href = '/signals')); }
        }
      };
      window.apexTgRoute();
      // tashqi havolalar (t.me) Telegram ichida ochiladi
      document.addEventListener('click', e => {
        if (e.defaultPrevented) return;
        const a = e.target.closest && e.target.closest('a[href^="https://t.me/"]');
        if (a && w.openTelegramLink) { e.preventDefault(); w.openTelegramLink(a.href); }
        const ext = !a && e.target.closest && e.target.closest('a[href^="http"]');
        if (ext && ext.origin !== location.origin && w.openLink) { e.preventDefault(); w.openLink(ext.href); }
      });
      // tugma bosilganda yengil tebranish
      document.addEventListener('click', e => {
        if (e.target.closest('.btn,.chip,.tabbar a,.ax-go,.ax-sbtn') && w.HapticFeedback) w.HapticFeedback.impactOccurred('light');
      }, { passive: true });
      // kirmagan bo'lsa: Telegram hisobi bilan avtomatik kirish
      if (document.body.dataset.user === '0' && w.initData && !sessionStorage.getItem('tg-login-tried')) {
        sessionStorage.setItem('tg-login-tried', '1');
        const r = await fetch('/auth/telegram/webapp', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ initData: w.initData }) });
        if (r.ok) location.replace(location.pathname === '/login' || location.pathname === '/signup' || location.pathname === '/' ? '/signals' : location.href);
      }
    } catch (e) { /* eski Telegram versiyasi */ }
  };
  document.head.appendChild(s);
})();
