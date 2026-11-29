(() => {
  const root = document.documentElement;
  // mavzu almashtirish (tanlov brauzerda eslab qolinadi)
  document.querySelectorAll('[data-theme-toggle]').forEach(b => b.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('apex-theme', next); } catch (e) {}
    b.textContent = next === 'light' ? '☾' : '☀';
  }));
  document.querySelectorAll('[data-theme-toggle]').forEach(b => b.textContent = root.dataset.theme === 'light' ? '☾' : '☀');

  // paydo bo'lish animatsiyasi
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .08 }) : null;
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = (Math.min(i, 8) * 60) + 'ms';
    io ? io.observe(el) : el.classList.add('in');
  });

  // kartalar ustida kursor nuri
  document.addEventListener('pointermove', e => {
    const c = e.target.closest && e.target.closest('.card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  });

  // raqamlarni sanab chiqish
  const fmt = (v, d) => { const [i, f] = Math.abs(v).toFixed(d).split('.'); return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? '.' + f : ''); };
  document.querySelectorAll('[data-count]').forEach(el => {
    const to = parseFloat(el.dataset.count), d = +(el.dataset.dec || 0), pre = el.dataset.pre || '', suf = el.dataset.suf || '';
    if (!isFinite(to) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(), dur = 1100;
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = pre + fmt(to * e, d) + suf; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });

  // tanga belgilari uchun rang
  const pal = ['#00FF87', '#60EFFF', '#C5A3FF', '#FFB7C5', '#A8FF00', '#F2995D', '#5A9CA4', '#00FFEF'];
  const paint = el => { const s = el.dataset.coin || ''; let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    el.style.background = `linear-gradient(140deg, ${pal[h % pal.length]}, ${pal[(h >>> 3) % pal.length]})`; };
  document.querySelectorAll('[data-coin]').forEach(paint);

  // bozor jadvalini jonli yangilash (narx o'zgarsa yashil/to'q sariq chaqnaydi)
  const px = v => v < 1 ? (+v.toPrecision(4)).toString() : fmt(v, v < 100 ? 4 : 2).replace(/\.?0+$/, '');
  const tables = document.querySelectorAll('[data-live-markets]');
  if (tables.length) setInterval(async () => {
    try {
      const rows = await (await fetch('/api/markets')).json();
      const by = Object.fromEntries(rows.map(r => [r.symbol, r]));
      tables.forEach(t => t.querySelectorAll('tr[data-sym]').forEach(tr => {
        const r = by[tr.dataset.sym]; if (!r) return;
        const p = tr.querySelector('.p'), c = tr.querySelector('.c'), old = parseFloat(p.dataset.v);
        if (r.price !== old) { p.dataset.v = r.price; p.textContent = px(r.price);
          tr.classList.remove('flash-up', 'flash-down'); void tr.offsetWidth; tr.classList.add(r.price > old ? 'flash-up' : 'flash-down'); }
        c.textContent = (r.change >= 0 ? '+' : '') + r.change.toFixed(2) + '%'; c.className = 'c ' + (r.change >= 0 ? 'up' : 'down');
      }));
    } catch (e) {}
  }, 4000);
})();
