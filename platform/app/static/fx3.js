/* Typing (letter rise, retype, word stream) va Delete (undo snackbar, chiqindi qutisi, dismiss, chip, grid collapse) */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
                  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private rejim */ } } };

  // ---- Letter rise: harflar pastdan ko'tariladi
  if (!reduce) $$('[data-rise]').forEach(el => {
    const t = el.textContent; el.textContent = ''; el.setAttribute('aria-label', t);
    [...t].forEach((c, i) => { const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i);
      s.textContent = c === ' ' ? ' ' : c; s.setAttribute('aria-hidden', 'true'); el.appendChild(s); });
  });
  // ---- Word stream: so'zlar oqim bo'lib chiqadi
  if (!reduce) $$('[data-stream]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/); el.textContent = '';
    words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'ws-word'; s.style.setProperty('--i', i);
      s.textContent = w; el.append(s, ' '); });
  });
  // ---- Retype: yozadi, o'chiradi, keyingisini yozadi
  if (!reduce) $$('[data-retype]').forEach(el => {
    const list = el.dataset.retype.split('|'); let k = 0, i = list[0].length, del = true;
    const tick = () => {
      if (document.hidden) return setTimeout(tick, 600);
      const w = list[k];
      if (del) { i--; if (i <= 0) { del = false; k = (k + 1) % list.length; } }
      else { i++; if (i >= list[k].length) { del = true; el.textContent = list[k]; return setTimeout(tick, 2200); } }
      el.textContent = (del ? w : list[k]).slice(0, Math.max(0, i));
      setTimeout(tick, del ? 35 : 70);
    };
    setTimeout(tick, 2400);
  });

  // ---- Snackbar + Undo
  let snack;
  function toast(text, ms, onUndo) {
    snack && snack.remove();
    snack = document.createElement('div'); snack.className = 'snack'; snack.setAttribute('role', 'status');
    snack.innerHTML = '<span></span>' + (onUndo ? '<button type="button">Qaytarish</button>' : '') + `<div class="tm"><i style="animation-duration:${ms}ms"></i></div>`;
    $('span', snack).textContent = text;
    document.body.appendChild(snack);
    requestAnimationFrame(() => snack.classList.add('on'));
    const me = snack;
    const hide = () => { me.classList.remove('on'); setTimeout(() => me.remove(), 450); };
    if (onUndo) $('button', me).addEventListener('click', () => { onUndo(); hide(); });
    setTimeout(hide, ms);
    return hide;
  }
  window.apexToast = toast;

  // chiqindi qutisi
  let bin = document.querySelector('.trash-bin');
  if (!bin) {
    bin = document.createElement('div'); bin.className = 'trash-bin'; bin.setAttribute('aria-hidden', 'true');
    bin.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
    document.body.appendChild(bin);
  }

  // balandlikni 0 ga yig'ish (grid collapse) va qaytarish
  function collapse(el) {
    const h = el.offsetHeight; el.style.height = h + 'px'; el.classList.add('collapsing'); void el.offsetHeight;
    el.style.height = '0px'; el.style.marginTop = el.style.marginBottom = '0px'; el.style.paddingTop = el.style.paddingBottom = '0px'; el.style.opacity = '0';
  }
  function restore(el) {
    el.classList.remove('to-trash', 'dismissing'); el.style.cssText = el.dataset.css || '';
    el.classList.remove('collapsing');
  }

  // ---- data-undo formalar: o'chirish 4 soniya kechikadi, "Qaytarish" bilan bekor qilinadi
  $$('form[data-undo]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const row = f.closest('article, .item, .card') || f; row.dataset.css = row.getAttribute('style') || '';
    const r = row.getBoundingClientRect(), b = { x: innerWidth - 42, y: innerHeight - 124 };
    bin.classList.add('on');
    if (!reduce) {
      row.style.setProperty('--tx', (b.x - (r.left + r.width / 2)) + 'px'); row.style.setProperty('--ty', (b.y - (r.top + r.height / 2)) + 'px');
      row.classList.add('to-trash');
      setTimeout(() => { bin.classList.add('gulp'); collapse(row); }, 560);
    } else row.style.display = 'none';
    let undone = false;
    toast(f.dataset.undo, 4000, () => { undone = true; restore(row); bin.classList.remove('on', 'gulp'); });
    setTimeout(async () => {
      bin.classList.remove('on', 'gulp');
      if (undone) return;
      try { await fetch(f.action, { method: 'POST', body: new FormData(f), credentials: 'same-origin' }); row.remove(); }
      catch (x) { restore(row); toast('Xatolik: o\'chirilmadi', 3000); }
    }, 4100);
  }));

  // ---- Dismiss: maslahat kartalari (bir marta yopilsa qaytmaydi)
  const gone = store.get('apex-dismissed', []);
  $$('[data-dismiss-key]').forEach(c => {
    if (gone.includes(c.dataset.dismissKey)) { c.remove(); return; }
    const x = $('.dismiss-x', c); x && x.addEventListener('click', () => {
      c.classList.add('dismissing'); setTimeout(() => collapse(c), 380); setTimeout(() => c.remove(), 800);
      store.set('apex-dismissed', [...gone, c.dataset.dismissKey]);
    });
  });

  // ---- Sevimli tangalar: yulduzcha, chip'lar (× bilan o'chirish)
  const favRow = $('[data-favs]');
  const lists = $$('[data-live-markets]');
  if (lists.length) {
    let favs = store.get('apex-favs', []);
    const save = () => store.set('apex-favs', favs);
    const paintStars = () => $$('.fav', document).forEach(s => s.classList.toggle('on', favs.includes(s.dataset.sym)));
    const renderChips = () => {
      if (!favRow) return;
      favRow.hidden = !favs.length;
      const have = new Set($$('.chip[data-fav]', favRow).map(c => c.dataset.fav));
      favs.filter(s => !have.has(s)).forEach(sym => {
        const c = document.createElement('a'); c.className = 'chip'; c.dataset.fav = sym; c.href = '/chart?symbol=' + sym;
        c.innerHTML = '★ <span></span><span class="x" role="button" aria-label="Olib tashlash">×</span>';
        $('span', c).textContent = sym.replace(/USDT$/, '');
        $('.x', c).addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); toggle(sym); });
        favRow.appendChild(c);
      });
      $$('.chip[data-fav]', favRow).forEach(c => { if (!favs.includes(c.dataset.fav) && !c.classList.contains('removing')) {
        c.classList.add('removing'); setTimeout(() => { c.remove(); favRow.hidden = !favs.length; }, 300); } });
    };
    const toggle = sym => {
      const had = favs.includes(sym);
      favs = had ? favs.filter(x => x !== sym) : [sym, ...favs].slice(0, 20); save(); paintStars(); renderChips();
      if (had) toast(sym.replace(/USDT$/, '') + ' sevimlilardan olindi', 3500, () => { favs = [sym, ...favs]; save(); paintStars(); renderChips(); });
    };
    lists.forEach(l => $$('.item[data-sym]', l).forEach(it => {
      const s = document.createElement('button'); s.type = 'button'; s.className = 'fav'; s.dataset.sym = it.dataset.sym; s.setAttribute('aria-label', 'Sevimli');
      s.textContent = '★'; s.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); toggle(it.dataset.sym); });
      it.prepend(s);
    }));
    paintStars(); renderChips();
  }

  // ---- Pastki oyna (sheet): tepasidan pastga tortsa yopiladi
  $$('dialog.sheet .sheet-panel').forEach(panel => {
    if (panel.dataset.drag) return; panel.dataset.drag = '1';
    const dlg = panel.closest('dialog'); let y0 = null, dy = 0, t0 = 0;
    const reset = () => { panel.style.transform = ''; dlg.style.setProperty('--sheet-dim', '1'); };
    panel.addEventListener('touchstart', e => {
      if (panel.scrollTop > 2 || e.target.closest('input,textarea,select,.gcard')) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); panel.style.transition = 'none';
    }, { passive: true });
    panel.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 0 && e.cancelable) e.preventDefault();
      panel.style.transform = `translateY(${dy}px)`;
      dlg.style.setProperty('--sheet-dim', String(Math.max(0, 1 - dy / 400)));
    }, { passive: false });
    panel.addEventListener('touchend', () => {
      if (y0 === null) return; y0 = null;
      const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.6;
      panel.style.transition = 'transform .28s cubic-bezier(.22,1,.36,1)';
      if (dy > 110 || fast) {
        panel.style.transform = 'translateY(105%)';
        setTimeout(() => { dlg.close(); panel.style.transition = 'none'; reset(); }, 260);
      } else reset();
    });
  });

  // ---- Kabinetda Telegramni ulash (bot orqali)
  const link = $('[data-tg-link]');
  if (link) link.addEventListener('click', async () => {
    const st = $('[data-tg-status]', link), w = window.open('about:blank', '_blank');
    const d = await fetch('/auth/telegram/start', { method: 'POST', credentials: 'same-origin' }).then(r => r.json()).catch(() => ({}));
    if (!d.ok) { w && w.close(); return toast(d.error || 'Xatolik', 3000); }
    if (w) w.location = d.url; else location.href = d.url;
    st.innerHTML = 'Botda tasdiqlang <span class="tdots"><i></i><i></i><i></i></span>';
    const t = setInterval(async () => {
      if (document.hidden) return;
      const s = await fetch('/auth/telegram/check?code=' + encodeURIComponent(d.code), { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({}));
      if (s.status === 'ok') { clearInterval(t); toast('Telegram ulandi ✅', 2500); setTimeout(() => location.reload(), 900); }
      if (s.status === 'expired') { clearInterval(t); st.textContent = 'Vaqt tugadi, qayta bosing'; }
    }, 2000);
  });
})();
