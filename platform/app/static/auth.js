/* Kirish kartasi: email ✓, parol kuchi, spinner -> "Xush kelibsiz", Google, Telegram bot va Mini App */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const root = $('#authx'); if (!root) return;
  const form = $('#axF'), go = $('#axGo'), err = $('#axErr');
  const panes = { form: $('#axForm'), wait: $('#axWait'), hello: $('#axHello') };
  const show = k => Object.entries(panes).forEach(([n, el]) => { el.hidden = n !== k; });
  const jpost = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body || {}) })
    .then(async r => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }));

  function hello(d) {
    show('hello');
    const ava = $('#axAva span');
    if (d.avatar && /^https:\/\//.test(d.avatar)) { ava.style.backgroundImage = `url("${d.avatar.replace(/"/g, '')}")`; ava.textContent = ''; }
    else ava.textContent = d.initial || '★';
    $('#axHi').textContent = (root.dataset.mode === 'signup' ? 'Xush kelibsiz, ' : 'Qaytganingiz bilan, ') + (d.name || 'treyder') + '!';
    setTimeout(() => { location.href = d.redirect || '/dashboard'; }, 1400);
  }
  function fail(msg) {
    go.classList.remove('busy', 'ok'); err.textContent = msg || 'Xatolik, qayta urinib ko\'ring';
    const f = $('.ax-field'); f && (f.classList.remove('shake'), void f.offsetWidth, f.classList.add('shake'));
  }

  // ---- email ✓ va "Salom, Ism"
  const email = form.email, fe = $('#fEmail'), hint = $('#hEmail'); let et;
  const reOk = v => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.trim());
  email.addEventListener('input', () => {
    fe.classList.remove('bad'); fe.classList.toggle('good', reOk(email.value)); err.textContent = '';
    clearTimeout(et); hint.classList.remove('on');
    if (root.dataset.mode !== 'login' || !reOk(email.value)) return;
    et = setTimeout(async () => {
      try {
        const d = await (await fetch('/api/auth/email?email=' + encodeURIComponent(email.value))).json();
        if (d.exists) { hint.textContent = '👋 Salom' + (d.name ? ', ' + d.name : '') + '! Parolni kiriting'; hint.classList.add('on'); }
      } catch (e) { /* tarmoq bo'lmasa jim */ }
    }, 450);
  });
  // ---- parolni ko'rsatish va kuchi
  const pass = form.password, eye = $('.ax-eye');
  eye.addEventListener('click', () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; eye.classList.toggle('on', on); });
  const meter = $('#meter');
  if (meter) pass.addEventListener('input', () => {
    const v = pass.value; let s = 0;
    if (v.length >= 8) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/\d/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v) || v.length >= 14) s++;
    meter.dataset.s = v ? Math.max(1, s) : 0;
  });

  // ---- email/parol yuborish
  form.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    if (!reOk(email.value)) { fe.classList.add('bad'); return fail('Email noto\'g\'ri'); }
    if (!pass.value || (root.dataset.mode === 'signup' && pass.value.length < 8)) return fail('Parol kamida 8 belgi bo\'lsin');
    if (form.agree && !form.agree.checked) return fail('Xavf haqidagi ogohlantirishga rozilik bering');
    go.classList.add('busy');
    try {
      const r = await fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const d = await r.json();
      if (!d.ok) return fail(d.error);
      go.classList.remove('busy'); go.classList.add('ok');
      setTimeout(() => hello(d), 450);
    } catch (x) { fail('Internet aloqasini tekshiring'); }
  });

  // ---- Google
  const g = $('#gBtn');
  function initGoogle() {
    if (!g || !window.google || !google.accounts) return false;
    google.accounts.id.initialize({ client_id: g.dataset.client, ux_mode: 'popup', callback: async res => {
      const d = await jpost('/auth/google', { credential: res.credential });
      d.ok ? hello(d) : fail(d.error);
    } });
    g.innerHTML = '';
    google.accounts.id.renderButton(g, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'uz', width: Math.min(g.offsetWidth || 300, 400) });
    return true;
  }
  if (g) { let n = 0; const t = setInterval(() => { if (initGoogle() || ++n > 40) clearInterval(t); }, 250); }

  // ---- Telegram Mini App ichida ochilsa: avtomatik kirish
  setTimeout(async () => {
    const tg = window.Telegram && Telegram.WebApp;
    if (!tg || !tg.initData) return;
    tg.expand && tg.expand();
    go.classList.add('busy');
    const d = await jpost('/auth/telegram/webapp', { initData: tg.initData });
    d.ok ? hello(d) : go.classList.remove('busy');
  }, 300);

  // ---- Telegram bot orqali
  const tgBtn = $('#tgBtn'); let poll = null;
  tgBtn.addEventListener('click', async () => {
    if (tgBtn.dataset.off) return fail('Telegram bot hali ulanmagan');
    const w = window.open('about:blank', '_blank');
    const d = await jpost('/auth/telegram/start');
    if (!d.ok) { w && w.close(); return fail(d.error); }
    if (w) w.location = d.url; else location.href = d.url;
    $('#tgOpen').href = d.url; show('wait');
    clearInterval(poll);
    poll = setInterval(async () => {
      if (document.hidden) return;
      try {
        const s = await (await fetch('/auth/telegram/check?code=' + encodeURIComponent(d.code), { credentials: 'same-origin' })).json();
        if (s.status === 'ok') { clearInterval(poll); hello(s); }
        else if (s.status === 'expired') { clearInterval(poll); show('form'); fail('Vaqt tugadi, qaytadan bosing'); }
      } catch (e) { /* keyingi urinish */ }
    }, 2000);
  });
  $('#tgCancel').addEventListener('click', () => { clearInterval(poll); poll = null; show('form'); });
})();
