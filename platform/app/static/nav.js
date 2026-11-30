/* Tez o'tish (SPA uslubida): sahifa to'liq qayta yuklanmaydi, faqat <main>, yuqori va pastki menyu almashadi.
   Barmoq tekkan zahoti keyingi sahifa oldindan olinadi, bosilganda u darhol qo'yiladi. */
(() => {
  const root = document.documentElement;
  const skip = /^\/(logout|auth\/|api\/|static\/|admin\/orders|trades\/|me\/|premium\/order)/;
  const ONCE = /lwc\.js|accounts\.google\.com|telegram-web-app/;
  const GLOBAL = ['effects.js', 'app.js', 'textfx.js', 'fx3.js'];
  const TTL = 30000;
  const cache = new Map();   // url -> {t, p: Promise<{html, url}>}

  const keyOf = href => { try { const u = new URL(href, location.href); return u.origin === location.origin && !skip.test(u.pathname) ? u.pathname + u.search : null; } catch (e) { return null; } };
  function get(key) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < TTL) return hit.p;
    const p = fetch(key, { credentials: 'same-origin', headers: { 'X-Apex-Nav': '1' } }).then(async r => {
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || !ct.includes('text/html')) throw new Error('nav');
      return { html: await r.text(), url: r.url };
    });
    p.catch(() => cache.delete(key));
    cache.set(key, { t: Date.now(), p });
    return p;
  }
  const warm = a => { const k = a && keyOf(a.href); if (k && k !== location.pathname + location.search && !a.target) get(k); };
  document.addEventListener('touchstart', e => warm(e.target.closest && e.target.closest('a[href]')), { passive: true });
  document.addEventListener('mouseover', e => warm(e.target.closest && e.target.closest('a[href]')), { passive: true });
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  const warmTabs = () => idle(() => document.querySelectorAll('.tabbar a[href]').forEach(warm));
  warmTabs();

  function runScripts(scope) {
    const loaded = new Set([...document.scripts].filter(s => !scope.contains(s)).map(s => s.src).filter(Boolean));
    scope.querySelectorAll('script').forEach(old => {
      if (old.src && ONCE.test(old.src) && loaded.has(old.src)) { old.remove(); return; }
      const s = document.createElement('script');
      [...old.attributes].forEach(a => s.setAttribute(a.name, a.value));
      s.async = false; s.textContent = old.textContent;
      old.replaceWith(s);
    });
    // umumiy sahifa skriptlari yangi kontent uchun qayta ishga tushadi
    GLOBAL.forEach(name => {
      const cur = [...document.scripts].find(s => s.src && s.src.includes('/static/' + name));
      if (!cur) return;
      const s = document.createElement('script'); s.src = cur.src; s.async = false; s.dataset.rerun = '1';
      document.body.appendChild(s); s.onload = () => s.remove();
    });
    if (window.apexTgRoute) window.apexTgRoute();
  }

  function swap(res, push) {
    const doc = new DOMParser().parseFromString(res.html, 'text/html');
    const nm = doc.querySelector('main');
    if (!nm) { location.href = res.url; return; }
    (window.__iv || []).splice(0).forEach(clearInterval);   // eski sahifa taymerlari to'xtaydi
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const apply = () => {
      document.title = doc.title;
      document.body.dataset.user = doc.body.dataset.user || '0';
      const oa = document.querySelector('.appbar'), na = doc.querySelector('.appbar');
      if (oa && na) oa.replaceWith(document.importNode(na, true));
      const ot = document.querySelector('.tabbar'), nt = doc.querySelector('.tabbar');
      const sig = b => [...b.querySelectorAll('a[href]')].map(a => a.getAttribute('href') + '|' + a.textContent.trim()).join(',');
      if (ot && nt) {
        if (sig(ot) === sig(nt)) {
          const on = [...nt.querySelectorAll('a[href]')].map(a => a.classList.contains('on'));
          [...ot.querySelectorAll('a[href]')].forEach((a, k) => a.classList.toggle('on', on[k]));
        } else ot.replaceWith(document.importNode(nt, true));
      }
      const main = document.importNode(nm, true);
      document.querySelector('main').replaceWith(main);
      if (push) history.pushState({ apex: 1 }, '', res.url);
      scrollTo(0, 0);
      root.classList.remove('leaving');
      return main;
    };
    let main;
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const vt = document.startViewTransition(() => { main = apply(); });
      vt.updateCallbackDone.then(() => { runScripts(main); after(); });
      vt.finished.finally(() => root.style.removeProperty('--nav-dir'));
    } else { main = apply(); runScripts(main); after(); }
    function after() { warmTabs(); if (window.apexGlass) window.apexGlass(); if (window.apexPill) window.apexPill(true); }
  }

  const tabIndex = path => [...document.querySelectorAll('.tabbar a[href]')].findIndex(a => a.getAttribute('href') === path);
  function setDir(key, push) {
    const from = tabIndex(location.pathname), to = tabIndex(key.split('?')[0]);
    const d = !push ? -1 : (from >= 0 && to >= 0 ? Math.sign(to - from) : 1);
    root.style.setProperty('--nav-dir', d); root.style.setProperty('--nav-abs', Math.abs(d));
  }
  async function go(key, push) {
    setDir(key, push);
    root.classList.add('leaving');
    try { swap(await get(key), push); cache.delete(key); }
    catch (e) { location.href = key; }
  }

  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download') || 'reload' in a.dataset) return;
    const key = keyOf(a.href);
    if (!key) return;
    if (a.hash && key === location.pathname + location.search) return;
    e.preventDefault();
    if (key === location.pathname + location.search) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (a.closest('.tabbar')) {
      a.closest('.tabbar').querySelectorAll('a[href]').forEach(x => x.classList.toggle('on', x === a));
      if (window.apexPill) window.apexPill(true);
    }
    go(key, true);
  });
  history.replaceState({ apex: 1 }, '', location.href);
  addEventListener('popstate', e => { if (e.state && e.state.apex) go(location.pathname + location.search, false); });
  addEventListener('pageshow', () => root.classList.remove('leaving'));
})();
