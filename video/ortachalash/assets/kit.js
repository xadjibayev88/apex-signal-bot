// FORMULA-8 «kit»: 8 blok, progress, tabletka, qiziqtirish kartasi, xarita va CTA umumiy; asosiy sahnalar film.js'da.
window.KIT = function (C, custom) {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const film = $('#film'), u = C.beat, AU = C.au || ['#8B5CF6', '#4F7CF7', '#14B8C6', '#2BD9A0'];
  const add = (tag, attrs, html, p = film) => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html || ''; p.appendChild(e); return e; };
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out', autoRound: false } });
  const fx = (n, t, g = .5) => OM.sfx(n, Math.max(0, t), { gain: g });
  OM.music(C.music);
  // zarb raqamlari: hook a/b · kirish · 1 · ? · 2 · ? · 3 · xarita · CTA
  const T = { s1: 0, s2: 5, s3: 10, m1: 15, q1: 27, m2: 31, q2: 43, m3: 47, map: 59, cta: 64 }, last = 73;
  const at = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v * u])), END = last * u;
  const B = [0, 5, 15, 27, 31, 43, 47, 59, last].map((v) => v * u);

  ['q1', 'q2'].forEach((id, i) => { $('#' + id).innerHTML = `<div class="tcard glass"><svg viewBox="0 0 220 220"><defs><linearGradient id="g${id}"><stop stop-color="${AU[0]}"/><stop offset=".5" stop-color="${AU[2]}"/><stop offset="1" stop-color="${AU[3]}"/></linearGradient></defs><circle class="spin" cx="110" cy="110" r="96" fill="none" stroke="url(#g${id})" stroke-width="13" stroke-linecap="round" stroke-dasharray="110 40"/><text x="110" y="149" text-anchor="middle">?</text></svg><div class="tw h"></div></div>`; });
  $('#map').innerHTML = `<div class="ttl h">${C.mapTitle || 'Esda qoladigan<br><span class="ag">3 narsa</span>'}</div>` + C.map.map((m, i) => `<div class="mi glass" style="top:${600 + i * 215}px"><i style="background:${(C.badge || ['#7C4DF0', '#3F6BE8', '#0F8F9C'])[i]}">${i + 1}</i><span>${m}</span></div>`).join('');
  $('#cta').innerHTML = `<img class="elogo" src="${C.logo}" alt=""><div class="ab h name" style="top:650px;font-size:112px">${C.brand}</div><div class="eb sub">Obuna bo'ling</div><div class="eb like"><svg viewBox="0 0 24 24" width="52" height="52"><path d="M12 21s-7.5-4.6-10-9.2C.4 8.4 2.4 4 6.3 4c2.2 0 3.7 1.3 4.6 2.6l1.1 1.5 1.1-1.5C14 5.3 15.5 4 17.7 4c3.9 0 5.9 4.4 4.3 7.8C19.5 16.4 12 21 12 21z" fill="#FF6B9A"/></svg>Layk bosing</div><div class="ab tg" style="top:1190px;font-size:44px;color:#C9CEF5">Telegramda ham bor:<br><b style="color:var(--alt)">${C.bot}</b></div><div class="eb save">Foydali bo'lsa, saqlab qo'ying</div><svg class="cur" style="top:890px" viewBox="0 0 40 40"><path d="M6 3l26 15-11 3 6 13-5 2-6-13-8 8z" fill="#fff" stroke="#070A1E" stroke-width="2"/></svg>`;
  const bar = add('div', { id: 'bar' }, '<i><b></b></i>'.repeat(8)), pill = add('div', { id: 'pill' });
  if (C.risk) add('div', { id: 'risk' }, C.risk);
  [['.g1', 500, 800], ['.g2', -500, -700], ['.g3', 400, -400]].forEach(([s, x, y]) => tl.fromTo('#bg ' + s, { x: 0, y: 0 }, { x, y, duration: END, ease: 'sine.inOut' }, 0));
  bar.querySelectorAll('b').forEach((b, i) => { b.style.background = AU[i % 4]; tl.fromTo(b, { scaleX: 0 }, { scaleX: 1, duration: B[i + 1] - B[i], ease: 'none' }, B[i]); });

  const ids = Object.keys(T);
  ids.forEach((id, i) => {
    const a = at[id], b = i + 1 < ids.length ? at[ids[i + 1]] : END, s = '#' + id;
    if (i) tl.set(s, { opacity: 1 }, a); if (b < END) tl.set(s, { opacity: 0 }, b);
    if (i) { tl.fromTo(s, { scale: 1.16, filter: 'blur(16px)' }, { scale: 1, filter: 'blur(0px)', duration: .45 }, a); fx(i % 2 ? 'whip' : 'whoosh', a - .05); }
    tl.fromTo(s, { y: 46 }, { y: -46, duration: b - a, ease: 'none', immediateRender: false }, a);
    if ($(s + ' .num')) tl.fromTo(s + ' .num', { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: .4 }, a + .05);
    if ($(s + ' > .ttl')) tl.fromTo(s + ' > .ttl', { opacity: 0, y: 70, filter: 'blur(14px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .5 }, a + .1);
  });

  gsap.set(pill, { xPercent: -50 }); pill.innerHTML = C.caps[0][1];
  C.caps.forEach(([b, h]) => tl.set(pill, { innerHTML: h }, b * u || .001).fromTo(pill, { scale: .9 }, { scale: 1, duration: .35, immediateRender: false }, b * u));
  tl.set(pill, { opacity: 0 }, at.cta);

  C.teases.forEach((txt, i) => {
    const s = i ? '#q2' : '#q1', a = at[s.slice(1)], tw = $(s + ' .tw');
    tl.fromTo(s + ' .tcard', { scale: .75, rotationX: 35, transformPerspective: 1500 }, { scale: 1, rotationX: 0, duration: .55 }, a)
      .fromTo(s + ' .spin', { rotation: 0, svgOrigin: '110 110' }, { rotation: 330, svgOrigin: '110 110', duration: 4 * u, ease: 'none' }, a);
    for (let c = 0; c <= txt.length; c++) tl.set(tw, { textContent: txt.slice(0, c) }, a + .15 + c * 1.05 / txt.length);
    fx('type', a + .15);
  });

  tl.fromTo('#map .mi', { x: (i) => i % 2 ? 700 : -700 }, { x: 0, duration: .55, stagger: .3 }, at.map + .25);
  [0, 1, 2].forEach((i) => fx('pop', at.map + .25 + i * .3));
  const e = at.cta, cur = '#cta .cur';
  const press = (s, t) => tl.fromTo(s, { scale: 1 }, { scale: .94, duration: .09, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, t);
  tl.fromTo('#cta .elogo', { rotationY: 80, scale: .4, transformPerspective: 1200 }, { rotationY: 0, scale: 1, duration: .7 }, e)
    .fromTo('#cta .elogo', { rotationY: 0 }, { rotationY: 16, duration: 1.1, yoyo: true, repeat: 2, ease: 'sine.inOut', immediateRender: false }, e + .75)
    .fromTo('#cta .name', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .45 }, e + .15)
    .fromTo('#cta .eb, #cta .tg', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: .4, stagger: .1 }, e + .3)
    .fromTo(cur, { x: 320, y: 500, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: .55 }, e + .8)
    .set('#cta .sub', { textContent: "Obuna bo'ldingiz ✓" }, e + 1.5)
    .to(cur, { y: 160, duration: .4, ease: 'power3.inOut' }, e + 1.7)
    .fromTo('#cta .like svg', { scale: 1 }, { scale: 1.4, duration: .16, yoyo: true, repeat: 1, ease: 'power2.out', immediateRender: false }, e + 2.15)
    .to(cur, { y: 480, duration: .45, ease: 'power3.inOut' }, e + 2.45)
    .set('#cta .save', { textContent: 'Saqlandi ✓' }, e + 3.05)
    .fromTo('#cta .save', { boxShadow: '0 0 0 0 rgba(45,212,191,.7)' }, { boxShadow: '0 0 0 44px rgba(45,212,191,0)', duration: .7, ease: 'power2.out', immediateRender: false }, e + 3.05);
  press('#cta .sub', e + 1.4); press('#cta .save', e + 2.95);
  fx('chime', e + .1, .6); fx('click', e + 1.4, .8); fx('pop', e + 2.15, .8); fx('click', e + 2.95, .8); fx('ding', e + 3.05, .5);

  // yordamchi harakatlar
  const api = { tl, fx, at, u, $, $$, END,
    slam: (s, t) => tl.fromTo(s, { scale: 2.6, opacity: 0, filter: 'blur(22px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: .45 }, t),
    up: (s, t, st = 0) => tl.fromTo(s, { opacity: 0, y: 80, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .45, stagger: st }, t),
    flip: (s, t) => { tl.fromTo(s, { rotationY: 0 }, { rotationY: 180, duration: .75, ease: 'power3.inOut' }, t); fx('whoosh', t); fx('ding', t + .5, .45); },
    drift: (s, a, b, k = 5) => tl.fromTo(s, { rotationY: -k, rotationX: k / 2, transformPerspective: 1700 }, { rotationY: k, rotationX: -k / 2, duration: b - a, ease: 'sine.inOut', immediateRender: false }, a),
    count: (s, from, to, t, d, f) => { const o = { v: from }; tl.fromTo(o, { v: from }, { v: to, duration: d, ease: 'power2.out', onUpdate() { $(s).textContent = f(o.v); }, immediateRender: false }, t); } };
  custom(api);
  tl.to({}, { duration: .01 }, END - .01);
  window.__timelines['film'] = tl;
};
