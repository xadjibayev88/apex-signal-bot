(() => { // hook grafigi: tekis bozor, keyin keskin o'sish (sxema, real narx emas)
  const c = [[620, 580], [580, 600], [600, 540], [540, 565], [565, 520], [520, 545], [545, 440], [440, 300], [300, 150], [150, 60]];
  document.querySelector('#s1 .ch').innerHTML = c.map(([o, k], i) => { const x = 40 + i * 94, up = k < o, col = up ? '#2BD9A0' : '#FF5C6C'; return `<g class="cd"><rect x="${x + 27}" y="${Math.min(o, k) - 34}" width="6" height="${Math.abs(o - k) + 68}" rx="3" fill="${col}"/><rect x="${x}" y="${Math.min(o, k)}" width="60" height="${Math.max(16, Math.abs(o - k))}" rx="12" fill="${col}"/></g>`; }).join('') + '<circle class="pg" cx="916" cy="60" r="30" fill="none" stroke="#fff" stroke-width="8"/>';
})();
KIT({ beat: .5, music: { src: 'assets/forward-motion.mp3', start: 56.37 }, logo: 'assets/app-icon-1024.png', brand: 'ApexTrader', bot: '@ApexTrade_Uz_bot', risk: '⚠ Futures savdosi yuqori xavfli · moliyaviy maslahat emas',
  teases: ["Lekin 1.5% kech kirsangiz…", "Endi eng muhimi: nima qilish kerak?"],
  map: ["Rejada: −2.5% / +2.5%", 'Kech kirish: −3.9% / +1.0%', "Narx ketdimi? Quvmang"],
  caps: [[0, 'Narx <u>uchib ketdi</u>'], [5, '<u>1.5%</u> kechikish'], [10, 'Tavakkal <u>o\'zgardi</u>'], [15, 'Reja <u>bo\'yicha</u>'], [21, 'Teng: <u>1 ga 1</u>'], [27, 'Endi <u>qarang</u>'], [31, 'Stop <u>uzoqlashdi</u>'], [37, 'Marjaning <u>79%</u>'], [43, '<u>Oxirgisi</u>'], [47, 'Narxni <u>quvmang</u>'], [53, "Kirmadingiz — <u>zarar yo'q</u>"], [59, "<u>Saqlab</u> qo'ying"]] },
({ tl, fx, at, slam, up, count }) => {
  tl.fromTo('#s1 .cd', { scaleY: .35, opacity: .35, transformOrigin: '50% 100%' }, { scaleY: 1, opacity: 1, duration: .35, stagger: .11 }, 0).fromTo('#s1 .h', { scale: 1.15 }, { scale: 1, duration: .5 }, 0)
    .fromTo('#s1 .pg', { scale: .4, opacity: 1, transformOrigin: '50% 50%' }, { scale: 2.6, opacity: 0, duration: .7, repeat: 1, ease: 'power2.out' }, 1.1).fromTo('#s1 .ch', { scale: 1 }, { scale: 1.1, transformOrigin: '100% 0%', duration: 2.5, ease: 'power1.in' }, 0);
  fx('whip', 0, .7); fx('type', .1); fx('ding', 1.1);
  const a = at.s2; slam('#s2 .ag', a + .1); up('#s2 .late', a + .7); tl.fromTo('#s2 .cn', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: .4 }, a + .9); count('#s2 .cn', 100, 101.5, a + 1, 1, (v) => v.toFixed(1) + '$'); fx('pop', a + .1); fx('type', a + 1);
  const b = at.s3; slam('#s3 .cn2', b + .1); count('#s3 .cn2', 0, 1.5, b + .15, .9, (v) => v.toFixed(1) + '%'); up('#s3 .h:not(.cn2)', b + .05, .7); tl.fromTo('#s3 .cn2', { rotation: 0 }, { rotation: -3, duration: 1.8, ease: 'none' }, b + .6); fx('pop', b + .1); fx('ding', b + .8);
  const lines = (m, t) => { tl.fromTo(`#${m} .lv`, { scaleX: 0, transformOrigin: '0 50%' }, { scaleX: 1, duration: .5, stagger: .25 }, t); fx('whoosh', t); };
  const m = at.m1; lines('m1', m + .4);
  tl.fromTo('#m1 .gz', { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: .7 }, m + 1.4).fromTo('#m1 .rz', { scaleY: 0, transformOrigin: '50% 0%' }, { scaleY: 1, duration: .7 }, m + 2.3);
  slam('#m1 .p1', m + 1.6); slam('#m1 .p2', m + 2.5); fx('pop', m + 1.5); fx('pop', m + 2.4);
  tl.fromTo('#m1 .lad', { rotationY: -6, transformPerspective: 1800 }, { rotationY: 6, duration: 6, ease: 'sine.inOut' }, m).fromTo('#m1 .pc', { scale: 1 }, { scale: 1.14, duration: .6, stagger: .5, yoyo: true, repeat: 1, ease: 'sine.inOut', immediateRender: false }, m + 3.6);
  // kech kirish: chiziq 100 → 101.5 ko'tariladi, qizil zona 1.6 barobar o'sadi
  const n = at.m2; tl.fromTo('#m2 .lad', { rotationY: 6, transformPerspective: 1800 }, { rotationY: -6, duration: 6, ease: 'sine.inOut' }, n);
  lines('m2', n + .2);
  const mv = { duration: 1.2, ease: 'power3.inOut' };
  tl.fromTo('#m2 .lv.e', { y: 0 }, { y: -210, ...mv }, n + 1.3).fromTo('#m2 .gz', { scaleY: 1 }, { scaleY: .4, ...mv }, n + 1.3).fromTo('#m2 .rz', { scaleY: 1 }, { scaleY: 1.6, ...mv }, n + 1.3);
  count('#m2 .ev', 100, 101.5, n + 1.4, 1, (v) => v.toFixed(1)); count('#m2 .rv', 2.5, 3.94, n + 1.6, 1.1, (v) => '−' + v.toFixed(1) + '%'); count('#m2 .mv', 50, 79, n + 3.2, 1.2, (v) => Math.round(v) + '%');
  slam('#m2 .p1', n + 2.4); tl.fromTo('#m2 .rv', { opacity: 0 }, { opacity: 1, duration: .3 }, n + .6); up('#m2 .mg', n + 3); tl.fromTo('#m2 .p2', { scale: 1 }, { scale: 1.12, duration: 1.4, ease: 'none', immediateRender: false }, n + 4.4);
  fx('whip', n + 1.3, .7); fx('type', n + 3.2); fx('ding', n + 4.3);
  const k = at.m3; [1, 2, 3].forEach((i) => { const t = k + .4 + (i - 1) * 1.1; tl.fromTo('#m3 .l' + i, { x: i % 2 ? -1000 : 1000 }, { x: 0, duration: .6 }, t).fromTo('#m3 .l' + i, { scale: 1 }, { scale: 1.04, duration: .5, yoyo: true, repeat: 1, ease: 'sine.inOut', immediateRender: false }, t + .6); fx('whoosh', t); fx('pop', t + .3, .4); });
  up('#m3 .zr, #m3 .zl', k + 3.6, .1); count('#m3 .cn3', 79, 0, k + 3.9, 1.2, (v) => Math.round(v) + '%'); fx('chime', k + 5);
});
