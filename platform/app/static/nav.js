/* Tez o'tish: barmoq tekkanda (yoki sichqoncha kelganda) keyingi sahifa oldindan yuklanadi */
(() => {
  const done = new Set([location.pathname + location.search]);
  const skip = /^\/(logout|auth\/|api\/|static\/|admin\/orders|trades\/|me\/)/;
  function prefetch(a) {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    let u; try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (u.origin !== location.origin || skip.test(u.pathname)) return;
    const key = u.pathname + u.search;
    if (done.has(key)) return; done.add(key);
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = key; l.as = 'document';
    document.head.appendChild(l);
  }
  const pick = e => prefetch(e.target.closest && e.target.closest('a[href]'));
  document.addEventListener('touchstart', pick, { passive: true });
  document.addEventListener('mouseover', pick, { passive: true });
  // pastki menyu sahifalari bo'sh vaqtda oldindan olinadi
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200));
  idle(() => document.querySelectorAll('.tabbar a[href]').forEach(prefetch));
  // bosilgan zahoti javob: tugma "bosildi" holatiga o'tadi
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('.tabbar a, a.item, .chip[href]');
    if (a && !e.defaultPrevented && a.origin === location.origin) document.documentElement.classList.add('leaving');
  });
  addEventListener('pageshow', () => document.documentElement.classList.remove('leaving'));
})();
