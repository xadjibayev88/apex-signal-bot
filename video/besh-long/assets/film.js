(() => { // sxema: bitta sabab, besh chiziq (real narx emas)
  const c = ['#F3F4FF', '#8B5CF6', '#4F7CF7', '#2DD4BF', '#A3A9D6'];
  document.querySelector('#s2 .gl').innerHTML = c.map((k, i) => { const y = 60 + i * 70, z = 420 + i * 62; return `<path class="p" d="M0 ${y + 30}L110 ${y}L230 ${y + 34}L340 ${y - 8}L440 ${y + 14}L560 ${y + 190}L650 ${y + 160}L790 ${z}L960 ${z + 30}" fill="none" stroke="${k}" stroke-width="${i ? 10 : 18}" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>`; }).join('');
  document.querySelector('#m3 .bs').innerHTML = [0, 1, 2, 3, 4].map((i) => `<i class="br" style="left:${i * 187.5}px;height:${420}px"></i>`).join('');
})();
KIT({ beat: .5, music: { src: 'assets/forward-motion.mp3', start: 56.37 }, logo: 'assets/app-icon-1024.png', brand: 'ApexTrader', bot: '@ApexTrade_Uz_bot', risk: '⚠ Futures savdosi yuqori xavfli · moliyaviy maslahat emas',
  teases: ["Beshtasi birdan ketsa nima bo'ladi?", "Buni qanday cheklash mumkin?"],
  map: ["Kriptoda ko'p tanga<br>BTC'ga ergashadi", "5 ta long, 5 ta stop =<br>balansning 25%i", "Umumiy tavakkalni<br>oldindan belgilang"],
  caps: [[0, 'Tarqatdim deb <u>o\'ylaysizmi?</u>'], [5, 'Bir tomonga <u>yuradi</u>'], [10, 'Stoplar <u>birga</u>'], [15, 'Stop — <u>marjaning yarmi</u>'], [21, 'Balansdan <u>5%</u>'], [27, 'Endi <u>beshtasi</u>'], [31, 'Birin-ketin <u>stop</u>'], [37, '200$ → <u>150$</u>'], [43, '<u>Oxirgisi</u>'], [47, '5 ta → <u>25%</u>'], [53, '2 ta → <u>10%</u>'], [59, "<u>Saqlab</u> qo'ying"]] },
({ tl, fx, at, slam, up, count, $$ }) => {
  tl.fromTo('#s1 .h:first-child', { scale: 1.15 }, { scale: 1, duration: .5 }, 0).fromTo('#s1 .tk', { scale: 1.4, rotation: (i) => i % 2 ? 14 : -14 }, { scale: 1, rotation: 0, duration: .5, stagger: .07 }, 0)
    .to('#s1 .tk', { x: (i) => [300, -300, 0, 300, -300][i], y: (i) => [170, 170, -70, -310, -310][i], duration: .6, ease: 'power3.inOut' }, .95).to('#s1 .tk', { scale: 1.25, duration: .8, ease: 'power2.out' }, 1.5);
  tl.set('#s1 .tk:nth-of-type(6)', { innerHTML: '5 × long' }, 1.45); slam('#s1 .one', 1.45); fx('whip', 0, .7); fx('whoosh', .95); fx('ding', 1.5, .7);
  const a = at.s2; up('#s2 .h', a + .02); tl.fromTo('#s2 .p', { strokeDasharray: 1, strokeDashoffset: .72 }, { strokeDashoffset: 0, duration: 1.7, stagger: .08, ease: 'power1.inOut' }, a); fx('type', a + .1); fx('ding', a + 1.4);
  const b = at.s3; up('#s3 .h:not(.cn)', b + .05, .15); count('#s3 .cn', 0, 5, b + .1, 1.1, (v) => Math.round(v)); tl.fromTo('#s3 .cn', { scale: .6 }, { scale: 1.08, duration: 2.4, ease: 'power2.out' }, b); fx('click', b + .2); fx('chime', b + 1);
  const m = at.m1; [['.a', .35], ['.b', 1.6], ['.c', 3]].forEach(([s, d], i) => { tl.fromTo('#m1 ' + s, { y: -260, scaleY: .5, opacity: 0 }, { y: 0, scaleY: 1, opacity: 1, duration: .55 }, m + d).fromTo('#m1 ' + s, { rotation: 0 }, { rotation: i % 2 ? 1.5 : -1.5, duration: 1.2, ease: 'sine.inOut', immediateRender: false }, m + d + .5); fx('pop', m + d); });
  count('#m1 .v', 0, 5, m + 3.3, .9, (v) => Math.round(v) + '%'); tl.fromTo('#m1 .v', { scale: 1 }, { scale: 1.15, duration: 1.3, ease: 'sine.inOut', immediateRender: false }, m + 4.4); fx('ding', m + 4.2);
  // domino: har yiqilishda balans 10$ kamayadi
  const n = at.m2, D = $$('#m2 .dm i'); tl.fromTo(D, { y: 420, opacity: 0 }, { y: 0, opacity: 1, duration: .45, stagger: .08 }, n + .3); up('#m2 .kick, #m2 .bl', n + .7, .1);
  D.forEach((d, i) => { const t = n + 1.7 + i * .5; tl.to(d, { rotation: 9, duration: .3, ease: 'power2.in' }, t).fromTo(d, { background: 'linear-gradient(160deg,#0F8F6B,#0A5E52)' }, { background: 'linear-gradient(160deg,#E0445A,#7A1024)', duration: .15, ease: 'none', immediateRender: false }, t + .2).set(d.querySelector('b'), { textContent: '−10$' }, t + .25).set('#m2 .bl', { textContent: 200 - (i + 1) * 10 + '$' }, t + .25).fromTo('#m2 .bl', { scale: 1.1 }, { scale: 1, duration: .25, immediateRender: false }, t + .25); fx('click', t + .25, .8); });
  slam('#m2 .pc', n + 4.4); tl.fromTo('#m2 .pc', { scale: 1 }, { scale: 1.14, duration: 1.1, ease: 'sine.inOut', immediateRender: false }, n + 4.9); fx('ding', n + 4.45);
  const k = at.m3, B = $$('#m3 .br'); tl.fromTo(B, { scaleY: 0 }, { scaleY: 1, duration: .5, stagger: .15 }, k + .35); up('#m3 .lb, #m3 .tv', k + .9, .15); fx('pop', k + .4); fx('pop', k + .9);
  tl.fromTo('#m3 .tv', { scale: 1 }, { scale: 1.07, duration: 1, ease: 'sine.inOut', immediateRender: false }, k + 1.7);
  [4, 3, 2].forEach((i, j) => { const t = k + 2.9 + j * .5; tl.to(B[i], { scaleY: 0, duration: .4, ease: 'power3.in' }, t).set('#m3 .n', { textContent: i }, t + .3).set('#m3 .tv', { textContent: `−${i * 5}%` }, t + .3); fx('click', t + .3); });
  tl.to(B.slice(0, 2), { x: 281, background: 'linear-gradient(180deg,#8B5CF6,#4F7CF7)', duration: .6, ease: 'power3.inOut' }, k + 4.4).to('#m3 .tv', { color: '#7C3AED', scale: 1.15, duration: .6 }, k + 4.4); fx('chime', k + 4.5);
});
