// FORMULA-8 reel quruvchisi (status-videos/instagram/FORMULA-8.md): 8 blok, tepada progress chizig'i,
// pastda subtitr tabletkasi, qiziqtirish kartasi, yakunda 3 fikr xaritasi va «Saqlab qo'ying» kursor bilan.
// Hammasi bitta GSAP timeline'da (seek-safe). Konfiguratsiya: <script id="cfg" type="application/json">.
(function () {
  const C = JSON.parse(document.getElementById('cfg').textContent);
  const film = document.getElementById('film');
  const AU = ['#8B5CF6', '#4F7CF7', '#14B8C6', '#2BD9A0'];
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rich = s => esc(s).replace(/\*(.+?)\*/g, '<span class="ag">$1</span>');
  const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || film).appendChild(e); return e; };

  // ---- vaqt jadvali (blok boshlanishlari) ----
  const D = { hook: 2.0, intro: 6.6, main: 6.2, tease: 2.2, map: 3.0, cta: 5.4 };
  const B = []; let t = 0;
  [['hook', D.hook], ['intro', D.intro], ['main', D.main], ['tease', D.tease], ['main', D.main], ['tease', D.tease], ['main', D.main], ['cta', D.map + D.cta]]
    .forEach(([k, d], i) => { B.push({ k, a: t, b: t + d, i }); t += d; });
  const END = t;

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  const FXM = { swish: 'whip', typing: 'type', shine: 'chime', success: 'ding' };
  const fx = (f, at, g = 1) => OM.sfx(FXM[f] || f, Math.max(0, at), { gain: g });
  OM.music(C.music);

  // ---- doimiy qatlamlar ----
  const bar = el('div', '', '', film); bar.id = 'f8bar';
  const segs = [...Array(8)].map(() => el('i', '', '<b></b>', bar));
  const pill = el('div', '', '', film); pill.id = 'f8pill';
  if (C.risk) { const r = el('div', '', esc(C.risk), film); r.id = 'f8risk'; }
  const cut = el('div', '', '', film); cut.id = 'f8cut';

  // ---- sahnalar ----
  const S = [];
  const scene = (id) => { const s = el('section', 'scene', '', film); s.id = id; S.push(s); return s; };

  // 1 hook
  const s1 = scene('b1');
  el('div', 'kick', esc(C.hook.kick || ''), s1);
  el('div', 'q disp', rich(C.hook.text), s1);
  if (C.hook.chips) { const r = el('div', 'chips', '', s1); C.hook.chips.forEach((c, i) => { const x = el('span', 'chip', esc(c), r); x.style.background = AU[i % 4]; }); }

  // 2 kirish + ushlagich hisoblagich
  const s2 = scene('b2');
  el('div', 't disp', rich(C.intro.text), s2);
  const ring = el('div', 'ring', `<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="170" class="tr"/><circle cx="200" cy="200" r="170" class="pr"/></svg><div class="num">0</div><div class="lab">${esc(C.intro.counterLabel)}</div>`, s2);
  const lock = el('div', 'locks', '', s2);
  C.mains.forEach((m, i) => el('div', 'lk glass', `<i style="background:${AU[i]}">${i + 1}</i><span>${esc(m.short)}</span>`, lock));

  // 3,5,7 asosiy
  const mainS = C.mains.map((m, i) => {
    const s = scene('m' + i);
    el('div', 'idx', `${i + 1} / 3`, s);
    el('div', 't disp', rich(m.title), s);
    if (m.big) el('div', 'big disp ag', esc(m.big), s);
    const list = el('div', 'rows', '', s);
    m.rows.forEach((r, j) => el('div', 'row glass', `<i style="background:${r.c || AU[j % 4]}">${esc(r.tag)}</i><div><b>${esc(r.main)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>`, list));
    if (m.note) el('div', 'note', rich(m.note), s);
    return s;
  });

  // 4,6 qiziqtirish
  const teaseS = C.teases.map((q, i) => {
    const s = scene('t' + i);
    el('div', 'card glass', `<svg class="qr" viewBox="0 0 220 220"><defs><linearGradient id="qg${i}" x1="0" x2="1"><stop offset="0" stop-color="#8B5CF6"/><stop offset=".5" stop-color="#14B8C6"/><stop offset="1" stop-color="#2BD9A0"/></linearGradient></defs><circle class="spin" cx="110" cy="110" r="92" fill="none" stroke="url(#qg${i})" stroke-width="12" stroke-dasharray="70 30"/><text x="110" y="142" text-anchor="middle">?</text></svg><div class="tw disp"></div>`, s);
    return s;
  });

  // 8 xarita + CTA
  const s8 = scene('b8');
  const map = el('div', 'map', `<div class="mt disp">${rich(C.mapTitle || 'Esda *qoladigan 3 narsa*')}</div>`, s8);
  C.mains.forEach((m, i) => el('div', 'mi glass', `<i style="background:${AU[i]}">${i + 1}</i><span>${esc(m.short)}</span>`, map));
  const cta = el('div', 'cta', '', s8);
  el('div', 'logo', `<img src="${esc(C.logo)}" alt="">`, cta);
  el('div', 'name disp ag', esc(C.brand), cta);
  el('div', 'btn sub', "Obuna bo'ling", cta);
  el('div', 'btn like', `<svg viewBox="0 0 200 200"><path d="M100 175 C40 130 15 100 15 65 C15 35 40 15 65 15 C82 15 94 25 100 38 C106 25 118 15 135 15 C160 15 185 35 185 65 C185 100 160 130 100 175 Z"/></svg>Layk bosing`, cta);
  el('div', 'tg', `Telegramda ham bor: <b>${esc(C.bot)}</b>`, cta);
  el('div', 'btn save', "Foydali bo'lsa, saqlab qo'ying", cta);
  const cur = el('div', 'cursor', '<svg viewBox="0 0 60 80"><path d="M4 4 L4 64 L20 50 L31 76 L42 71 L31 46 L52 46 Z"/></svg>', s8);

  // ---- fon ----
  if (C.bg === 'apex' && window.APEXBG) window.APEXBG(tl, END, { seed: C.seed || 11 });
  else {
    const bgx = document.getElementById('bgx');
    ['#b1x', '#b2x', '#b3x', '#b4x'].forEach((id, i) => tl.fromTo(id, { x: 0, y: 0 }, { x: [420, -520, 560, -500][i], y: [700, -300, -500, -600][i], duration: END, ease: 'sine.inOut' }, 0));
    tl.fromTo('#dots', { y: 0 }, { y: -54 * 6, duration: END, ease: 'none' }, 0);
  }
  tl.fromTo('.ag', { backgroundPosition: '0% 0' }, { backgroundPosition: '200% 0', duration: 2.4, ease: 'none', repeat: Math.max(0, Math.floor(END / 2.4) - 1) }, 0);

  // ---- sahna almashishi (crossfade emas: ichkariga zoom + blur, aurora chaqnash) ----
  const sceneOf = [s1, s2, mainS[0], teaseS[0], mainS[1], teaseS[1], mainS[2], s8];
  B.forEach((blk, i) => {
    const s = sceneOf[i];
    if (i === 0) tl.set(s, { opacity: 1 }, 0);
    else {
      tl.set(s, { opacity: 1 }, blk.a);
      tl.fromTo(s, { scale: 1.14, filter: 'blur(14px)' }, { scale: 1, filter: 'blur(0px)', duration: .45 }, blk.a);
      tl.fromTo(cut, { opacity: .4 }, { opacity: 0, duration: .25, ease: 'power2.out', immediateRender: false }, blk.a);
      fx('swish', blk.a, .45);
    }
    if (i < 7) { tl.to(s, { scale: .92, filter: 'blur(14px)', duration: .28, ease: 'power3.in' }, blk.b - .28); tl.set(s, { opacity: 0 }, blk.b); }
    // doimiy sekin kamera siljishi (to'xtab qolmaslik uchun)
    tl.fromTo(s, { y: 0 }, { y: -36, duration: blk.b - blk.a, ease: 'sine.inOut', immediateRender: false }, blk.a);
    // progress segmenti
    tl.set(segs[i], { className: 'on' }, blk.a);
    tl.fromTo(segs[i].firstChild, { scaleX: 0, background: AU[i % 4] }, { scaleX: 1, duration: blk.b - blk.a, ease: 'none' }, blk.a);
  });

  // ---- subtitr tabletkasi: 2–3 so'z, hozirgi so'z ostida gradient chiziq ----
  const caps = C.caps; // har blok uchun bo'laklar ro'yxati
  B.forEach((blk, i) => {
    const parts = caps[i] || []; if (!parts.length) return;
    const span = (blk.k === 'cta' ? blk.b - 1.4 : blk.b) - blk.a - .2;
    const per = span / parts.length;
    parts.forEach((p, j) => {
      const at = blk.a + .1 + j * per;
      const words = p.split(' ');
      const html = words.map((w, k) => `<span class="w" data-k="${k}">${esc(w)}</span>`).join(' ');
      tl.set(pill, { innerHTML: html, opacity: 1 }, at);
      tl.fromTo(pill, { y: 24, scale: .96 }, { y: 0, scale: 1, duration: .3 }, at);
      const wp = per / words.length;
      words.forEach((w, k) => tl.call(() => { pill.querySelectorAll('.w').forEach(n => n.classList.toggle('cur', +n.dataset.k === k)); }, null, at + k * wp));
    });
  });
  tl.set(pill, { opacity: 0 }, END - 1.3);

  // ---- 1 hook: kadr 0 da to'liq ko'rinadi ----
  tl.fromTo('#b1 .q', { scale: 1.1, filter: 'blur(2px)' }, { scale: 1, filter: 'blur(0px)', duration: .5 }, 0)
    .fromTo('#b1 .kick', { y: -30, opacity: .6 }, { y: 0, opacity: 1, duration: .4 }, 0)
    .fromTo('#b1 .chip', { y: 60, scale: .6, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .45, stagger: .08 }, .25)
    .fromTo('#b1 .q', { scale: 1 }, { scale: 1.05, duration: D.hook, ease: 'sine.inOut', immediateRender: false }, .5);
  fx('whoosh', 0, .6); fx('pop', .3, .5);

  // ---- 2 kirish: hisoblagich 0 → N (10 s gacha ushlaydi) ----
  const b2 = B[1].a;
  const pr = s2.querySelector('.pr'); const L = 2 * Math.PI * 170; pr.style.strokeDasharray = L;
  const num = s2.querySelector('.num'); const cnt = { v: 0 };
  tl.fromTo('#b2 .t', { y: -60, opacity: 0 }, { y: 0, opacity: 1, duration: .45 }, b2 + .1)
    .fromTo(pr, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: D.intro - 1.2, ease: 'power1.inOut' }, b2 + .4)
    .fromTo(cnt, { v: 0 }, { v: C.intro.counterTo, duration: D.intro - 1.2, ease: 'power1.inOut', onUpdate: () => { num.textContent = Math.round(cnt.v); } }, b2 + .4)
    .fromTo('#b2 .lk', { x: 120, opacity: 0, filter: 'blur(10px)' }, { x: 0, opacity: 1, filter: 'blur(6px)', duration: .45, stagger: .5 }, b2 + 1.2);
  fx('pop', b2 + 1.2, .4); fx('pop', b2 + 1.7, .4); fx('pop', b2 + 2.2, .4);

  // ---- asosiy bloklar ----
  [2, 4, 6].forEach((bi, i) => {
    const a = B[bi].a, s = '#m' + i, n = C.mains[i].rows.length;
    tl.fromTo(`${s} .idx`, { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: .35 }, a + .05)
      .fromTo(`${s} .t`, { y: -70, opacity: 0 }, { y: 0, opacity: 1, duration: .45 }, a + .1);
    if (C.mains[i].big) tl.fromTo(`${s} .big`, { scale: .4, opacity: 0 }, { scale: 1, opacity: 1, duration: .5 }, a + .45);
    const r0 = a + (C.mains[i].big ? .9 : .6), rs = Math.min(.75, (D.main - 2.4) / n);
    tl.fromTo(`${s} .row`, { x: -160, opacity: 0, filter: 'blur(8px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', duration: .45, stagger: rs }, r0)
      .fromTo(`${s} .row i`, { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: .4, stagger: rs }, r0 + .05);
    for (let j = 0; j < n; j++) fx(j ? 'click' : 'pop', r0 + j * rs, .4);
    // sekin, chiziqli surilish: qatorlar o'qilayotganda kadr to'xtab qolmasin (MOTION.md: 1 s+ to'xtash faqat oxirgi kartada)
    tl.fromTo(`${s} .rows`, { y: 0, scale: 1 }, { y: C.mains[i].big ? 70 : -130, scale: 1.06, duration: D.main - (r0 - a) - .1, ease: 'none', immediateRender: false }, r0 + .5);
    if (C.mains[i].note) tl.fromTo(`${s} .note`, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .4 }, r0 + n * rs + .1);
  });

  // ---- qiziqtirish: yozuv mashinkasi + aylanuvchi «?» ----
  [3, 5].forEach((bi, i) => {
    const a = B[bi].a, s = '#t' + i, txt = C.teases[i], tw = document.querySelector(`${s} .tw`);
    tl.fromTo(`${s} .card`, { scale: .8, opacity: 0 }, { scale: 1, opacity: 1, duration: .4 }, a + .05)
      .fromTo(`${s} .qr .spin`, { rotation: 0 }, { rotation: 300, duration: D.tease, ease: 'none', svgOrigin: '110 110' }, a);
    const n = txt.length, span = 1.1;
    for (let c = 0; c <= n; c++) tl.set(tw, { textContent: txt.slice(0, c) }, a + .2 + c * span / n);
    fx('typing', a + .2, .5);
  });

  // ---- 8 xarita + CTA ----
  const a8 = B[7].a, c8 = a8 + D.map;
  tl.fromTo('#b8 .mt', { y: -60, opacity: 0 }, { y: 0, opacity: 1, duration: .45 }, a8 + .05)
    .fromTo('#b8 .mi', { x: -140, opacity: 0 }, { x: 0, opacity: 1, duration: .4, stagger: .35 }, a8 + .4)
    .to('#b8 .map', { y: -80, scale: .9, opacity: 0, filter: 'blur(12px)', duration: .3, ease: 'power3.in' }, c8 - .3)
    .set('#b8 .cta', { opacity: 1 }, c8)
    .fromTo('#b8 .logo', { scale: .3, rotation: -15 }, { scale: 1, rotation: 0, duration: .5 }, c8)
    .fromTo('#b8 .name', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .4 }, c8 + .1)
    .fromTo('#b8 .btn, #b8 .tg', { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: .4, stagger: .2 }, c8 + .3)
    // kursor: obuna → layk → saqlash
    .fromTo(cur, { x: 300, y: 500, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: .5 }, c8 + .9)
    .fromTo('#b8 .sub', { scale: 1 }, { scale: .94, duration: .1, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, c8 + 1.4)
    .set('#b8 .sub', { textContent: "Obuna bo'ldingiz ✓", background: 'rgba(255,255,255,.14)' }, c8 + 1.5)
    .to(cur, { y: 150, duration: .4, ease: 'power3.inOut' }, c8 + 1.7)
    .set('#b8 .like', { className: 'btn like on' }, c8 + 2.15)
    .fromTo('#b8 .like svg', { scale: 1 }, { scale: 1.35, duration: .18, yoyo: true, repeat: 1, ease: 'power2.out', immediateRender: false }, c8 + 2.15)
    .to(cur, { y: 420, duration: .45, ease: 'power3.inOut' }, c8 + 2.5)
    .fromTo('#b8 .save', { scale: 1 }, { scale: .93, duration: .1, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, c8 + 3.0)
    .set('#b8 .save', { textContent: 'Saqlandi ✓' }, c8 + 3.1)
    .fromTo('#b8 .save', { boxShadow: '0 0 0 0 rgba(45,212,191,.6)' }, { boxShadow: '0 0 0 40px rgba(45,212,191,0)', duration: .7, ease: 'power2.out' }, c8 + 3.1)
    .fromTo('#b8 .logo', { y: 0 }, { y: -18, duration: .9, yoyo: true, repeat: 3, ease: 'sine.inOut', immediateRender: false }, c8 + .6)
    .to({}, { duration: .01 }, END);
  fx('shine', a8, .6); fx('pop', a8 + .4, .4); fx('pop', a8 + .75, .4); fx('pop', a8 + 1.1, .4);
  fx('shine', c8, .7); fx('click', c8 + 1.4, .8); fx('pop', c8 + 2.15, .8); fx('click', c8 + 3.0, .8); fx('success', c8 + 3.1, .6);

  window.__timelines['film'] = tl;
  window.F8 = { B, END };
})();
