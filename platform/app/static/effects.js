/* ApexTrader UI effektlari: Odometer Roll, Skeleton Loading, Pull to Refresh, Swipe to Delete, Confetti Burst. */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (v, d) => { const [i, f] = Math.abs(v).toFixed(d).split('.'); return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? '.' + f : ''); };
  const px = v => v < 1 ? (+v.toPrecision(4)).toString() : fmt(v, v < 100 ? 4 : 2).replace(/\.?0+$/, '');

  // ---- Odometer Roll: raqamlar hisoblagichdek aylanadi
  function odo(el, text) {
    if (reduce) { el.textContent = text; return; }
    let w = el.querySelector(':scope > .odo');
    if (!w || w.dataset.len !== String(text.length)) {
      el.textContent = '';
      w = document.createElement('span'); w.className = 'odo'; w.dataset.len = String(text.length);
      for (const ch of text) {
        const d = document.createElement('span'); d.className = 'd';
        d.innerHTML = /\d/.test(ch) ? '<span>' + '0123456789'.split('').map(n => `<i>${n}</i>`).join('') + '</span>' : `<span><i>${ch}</i></span>`;
        w.appendChild(d);
      }
      el.appendChild(w);
    }
    [...text].forEach((ch, i) => {
      const col = w.children[i].firstChild;
      if (/\d/.test(ch)) col.style.transform = `translateY(${-ch * 1.15}em)`; else col.firstChild.textContent = ch;
    });
  }
  window.apexOdo = odo;
  $$('[data-odo]').forEach(el => {
    const t = el.textContent.trim();
    odo(el, t.replace(/\d/g, '0'));
    setTimeout(() => odo(el, t), 80);
  });

  // ---- Skeleton Loading: bozor ro'yxati serverda bo'sh kelsa, skelet ko'rsatib ma'lumotni olib kelish
  const emptyList = $('[data-live-markets][data-empty]');
  if (emptyList) {
    const sk = '<div class="skel-row"><span class="skel c"></span><span class="l"><i class="skel" style="width:40%"></i><i class="skel" style="width:25%"></i></span><span class="skel r"></span></div>';
    emptyList.innerHTML = sk.repeat(8);
    const none = '<div class="empty">Bozor ma\'lumotlari hozir mavjud emas.</div>';
    fetch('/api/markets').then(r => r.json()).then(rows => {
      if (!rows.length) { emptyList.innerHTML = none; return; }
      emptyList.innerHTML = rows.slice(0, +(emptyList.dataset.limit || 60)).map(m => {
        const b = m.symbol.replace(/USDT$/, '');
        return `<a class="item" href="/trade?symbol=${m.symbol}" data-sym="${m.symbol}" data-name="${b.toLowerCase()}">` +
          `<span class="coin"><img src="/static/coins/${b.toLowerCase()}.svg" alt="" onerror="this.parentNode.textContent='${b.slice(0, 3)}';this.parentNode.classList.add('letter')"></span>` +
          `<div class="name"><b>${b}<small>/USDT</small></b></div><div class="px num"><span class="p" data-v="${m.price}">${px(m.price)}</span></div>` +
          `<div class="chg num c ${m.change >= 0 ? 'up' : 'down'}">${m.change >= 0 ? '+' : ''}${m.change.toFixed(2)}%</div></a>`;
      }).join('');
    }).catch(() => { emptyList.innerHTML = none; });
  }

  // ---- Pull to Refresh (telefon): sahifa tepasida pastga tortib yangilash
  if (!window.__ptr) { window.__ptr = 1;
  const ptr = document.createElement('div'); ptr.id = 'ptr';
  ptr.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
  document.body.appendChild(ptr);
  let y0 = null, pull = 0;
  addEventListener('touchstart', e => { y0 = (scrollY <= 0 && !$('dialog[open]') && !e.target.closest('.swipe')) ? e.touches[0].clientY : null; pull = 0; }, { passive: true });
  addEventListener('touchmove', e => {
    if (y0 === null) return;
    pull = Math.max(0, Math.min(120, (e.touches[0].clientY - y0) * 0.5));
    ptr.style.transform = `translateY(${pull - 50}px) rotate(${pull * 3}deg)`; ptr.style.opacity = Math.min(1, pull / 60);
  }, { passive: true });
  addEventListener('touchend', () => {
    if (y0 === null) return; y0 = null;
    if (pull > 70) { ptr.classList.add('go'); ptr.style.transform = 'translateY(30px)'; setTimeout(() => location.reload(), 350); }
    else { ptr.style.transform = 'translateY(-60px)'; ptr.style.opacity = 0; }
  });
  }

  // ---- Swipe to Delete: ochiq pozitsiya kartasini chapga surib "Yopish" tugmasini ochish
  $$('.swipe').forEach(w => {
    const card = $('.card', w), max = 120; let x0 = null, dx = 0;
    card.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; card.style.transition = 'none'; }, { passive: true });
    card.addEventListener('touchmove', e => { if (x0 === null) return; dx = Math.min(0, Math.max(-max - 30, e.touches[0].clientX - x0)); card.style.transform = `translateX(${dx}px)`; }, { passive: true });
    card.addEventListener('touchend', () => { card.style.transition = ''; card.style.transform = dx < -max * 0.55 ? `translateX(${-max}px)` : ''; x0 = null; });
  });

  // ---- Confetti Burst: foyda bilan yopilgan savdo yoki yangi olingan target
  function confetti() {
    if (reduce) return;
    const c = document.createElement('canvas'), k = devicePixelRatio || 1;
    c.id = 'confetti'; c.width = innerWidth * k; c.height = innerHeight * k; document.body.appendChild(c);
    const g = c.getContext('2d'), cols = ['#00FF87', '#60EFFF', '#C5A3FF', '#FFB7C5'], P = [];
    for (let i = 0; i < 140; i++) P.push({ x: c.width / 2, y: c.height * 0.42, vx: (Math.random() - 0.5) * 22 * k, vy: (-Math.random() * 18 - 6) * k,
      r: (Math.random() * 5 + 3) * k, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[i % 4] });
    let t = 0;
    (function frame() {
      g.clearRect(0, 0, c.width, c.height);
      for (const p of P) {
        p.vy += 0.55 * k; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 110);
        g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore();
      }
      if (++t < 120) requestAnimationFrame(frame); else c.parentNode && c.parentNode.removeChild(c);
    })();
  }
  window.apexConfetti = confetti;
  if ($('[data-celebrate]')) setTimeout(confetti, 300);
  try {  // yangi TP olingan signal birinchi marta ko'rilganda
    const had = localStorage.getItem('apex-tp-seen'), seen = new Set(JSON.parse(had || '[]'));
    let fresh = false;
    $$('[data-tp-key]').forEach(el => { if (!seen.has(el.dataset.tpKey)) { if (had) fresh = true; seen.add(el.dataset.tpKey); } });
    localStorage.setItem('apex-tp-seen', JSON.stringify([...seen].slice(-300)));
    if (fresh) setTimeout(confetti, 400);
  } catch (e) { /* localStorage yo'q bo'lsa effekt shunchaki chiqmaydi */ }
})();
