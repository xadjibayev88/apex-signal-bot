(() => {
  const root = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- mavzu
  const meta = $('meta[name=theme-color]');
  const paintTheme = () => {
    const light = root.dataset.theme === 'light';
    $$('[data-theme-toggle] use').forEach(u => u.setAttribute('href', light ? '#i-moon' : '#i-sun'));
    if (meta) meta.content = light ? '#EFE9E0' : '#0A0A14';
  };
  // Rejim almashishi: yangi ko'rinish bosilgan nuqtadan aylana bo'lib kengayadi (videodagidek)
  $$('[data-theme-toggle]').forEach(b => b.addEventListener('click', e => {
    const flip = () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('apex-theme', root.dataset.theme); } catch (err) {}
      paintTheme();
    };
    if (!document.startViewTransition || reduce) { flip(); return; }
    const r = b.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theme-vt');
    const vt = document.startViewTransition(flip);
    vt.ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    vt.finished.finally(() => root.classList.remove('theme-vt'));
  }));
  paintTheme();

  // ---- paydo bo'lish
  const io = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0, rootMargin: '0px 0px -10px 0px' }) : null;
  $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (Math.min(i, 4) * 30) + "ms"; io ? io.observe(el) : el.classList.add('in'); });

  // ---- kartalarda nur
  if (!window.__pm && (window.__pm = matchMedia('(pointer:fine)').matches)) document.addEventListener('pointermove', e => {
    const c = e.target.closest && e.target.closest('.card'); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  // ---- raqamlar
  const fmt = (v, d) => { const [i, f] = Math.abs(v).toFixed(d).split('.'); return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? '.' + f : ''); };
  const px = v => v < 1 ? (+v.toPrecision(4)).toString() : fmt(v, v < 100 ? 4 : 2).replace(/\.?0+$/, '');
  if (!reduce) $$('[data-count]').forEach(el => {
    const to = parseFloat(el.dataset.count), d = +(el.dataset.dec || 0), pre = el.dataset.pre || '', suf = el.dataset.suf || '';
    if (!isFinite(to)) return;
    const t0 = performance.now(), dur = 1000;
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); el.textContent = pre + fmt(to * e, d) + suf; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });

  // ---- harfli tanga belgilari
  const pal = ['#00FF87', '#60EFFF', '#C5A3FF', '#FFB7C5', '#A8FF00', '#F2995D', '#5A9CA4', '#00FFEF'];
  $$('.coin.letter[data-coin]').forEach(el => { let h = 0; for (const ch of el.dataset.coin) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    el.style.background = `linear-gradient(140deg, ${pal[h % pal.length]}, ${pal[(h >>> 3) % pal.length]})`; });

  // ---- bottom sheet
  $$('[data-open]').forEach(b => b.addEventListener('click', () => { const d = document.getElementById(b.dataset.open); d && d.showModal(); }));
  $$('dialog.sheet').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
  });

  // ---- slayderlar
  const rangeFill = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
  $$('input[type=range]').forEach(r => {
    const out = r.parentElement.querySelector('[data-lev-out],[data-out]');
    const upd = () => { rangeFill(r); if (out) out.textContent = r.value + (r.hasAttribute('data-lev') ? 'x' : (r.dataset.suffix || '')); };
    r.addEventListener('input', upd); upd();
  });

  // ---- signal filtri
  const filt = $('[data-filter]');
  if (filt) filt.addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    $$('[data-f]', filt).forEach(x => x.classList.toggle('on', x === b));
    $$('[data-list] [data-status]').forEach(c => c.style.display = (b.dataset.f === 'all' || c.dataset.status === b.dataset.f) ? '' : 'none');
  });

  // ---- bozor: qidiruv, saralash, jonli narx
  const search = $('[data-search]');
  if (search) search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    $$('[data-live-markets] .item').forEach(it => it.style.display = !q || it.dataset.name.includes(q) ? '' : 'none');
  });
  let sortBy = 'vol';
  const sorter = $('[data-sort]');
  const resort = () => {
    const list = $('[data-live-markets]'); if (!list || !sorter) return;
    const items = $$('.item', list), val = it => parseFloat($('.c', it).textContent);
    if (sortBy === 'vol') items.sort((a, b) => a.dataset.i - b.dataset.i);
    else items.sort((a, b) => sortBy === 'gain' ? val(b) - val(a) : val(a) - val(b));
    items.forEach(it => list.appendChild(it));
  };
  $$('[data-live-markets] .item').forEach((it, i) => it.dataset.i = i);
  if (sorter) sorter.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    sortBy = b.dataset.s; $$('[data-s]', sorter).forEach(x => x.classList.toggle('on', x === b)); resort();
  });
  const lists = $$('[data-live-markets]');
  // faqat ekranda ko'rinib turgan qatorlar yangilanadi (200 qatorni har safar qayta chizmaslik uchun)
  const seen = new Set();
  const vio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)), { rootMargin: '120px 0px' }) : null;
  lists.forEach(l => $$('.item[data-sym]', l).forEach(it => vio ? vio.observe(it) : seen.add(it)));
  if (lists.length) setInterval(async () => {
    if (document.hidden || !seen.size) return;
    try {
      const rows = await (await fetch('/api/markets')).json();
      const by = Object.fromEntries(rows.map(r => [r.symbol, r]));
      seen.forEach(it => {
        const r = by[it.dataset.sym]; if (!r) return;
        const p = $('.p', it), c = $('.c', it), old = parseFloat(p.dataset.v);
        if (r.price !== old) { p.dataset.v = r.price; p.textContent = px(r.price);
          it.classList.remove('flash-up', 'flash-down'); requestAnimationFrame(() => it.classList.add(r.price > old ? 'flash-up' : 'flash-down')); }
        c.textContent = (r.change >= 0 ? '+' : '') + r.change.toFixed(2) + '%'; c.className = 'chg num c ' + (r.change >= 0 ? 'up' : 'down');
      });
      if (sortBy !== 'vol') resort();
    } catch (e) {}
  }, 8000);

  // ---- savdo formasi
  const f = $('#tf');
  if (f) {
    const sym = $('#sym'), priceEl = $('#price'); let last = parseFloat((priceEl.textContent || '').replace(/\s/g, '')) || 0;
    const o = k => $(`[data-o=${k}]`, f);
    const show = () => {
      const m = +f.margin.value, l = +f.leverage.value, st = +f.stop.value;
      if (!last || !m || !l) return;
      const n = m * l, q = n / last;
      o('n').textContent = fmt(n, 2); o('q').textContent = q < 1 ? q.toPrecision(4) : fmt(q, 3);
      o('r').textContent = st ? '-' + fmt(Math.abs(last - st) * q, 2) : '—';
    };
    const norm = v => { v = v.trim().toUpperCase(); return v.endsWith('USDT') ? v : v + 'USDT'; };
    const upd = async () => {
      if (document.hidden) return;
      try { const j = await (await fetch('/api/price/' + encodeURIComponent(norm(sym.value)))).json();
        if (j.price) { last = j.price; priceEl.textContent = px(last); show(); } } catch (e) {}
    };
    sym.addEventListener('change', () => { location.href = '/trade?symbol=' + encodeURIComponent(norm(sym.value)); });
    $$('[data-pct]', f).forEach(b => b.addEventListener('click', () => {
      const bal = parseFloat(f.margin.dataset.bal) || 0; f.margin.value = (bal * b.dataset.pct / 100).toFixed(2);
      $$('[data-pct]', f).forEach(x => x.classList.toggle('on', x === b)); show();
    }));
    f.addEventListener('input', show);
    $$('input[name=side]', f).forEach(r => r.addEventListener('change', () => { const go = $('#go'); go.classList.toggle('down', r.value === 'SHORT' && r.checked); }));
    show(); upd(); setInterval(upd, 5000);
  }
})();
