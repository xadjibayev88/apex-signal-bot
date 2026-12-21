// ApexTrader — «Spred nima?» · ref-23 (brend-reel: tez kesmalar, shisha 3D logo, telefon) + ref-16 hisoblagich · FORMULA-8.
(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  const fx = (n, t, g = 1) => OM.sfx(n, Math.max(0, t), { gain: g });
  OM.music({ src: 'assets/forward-motion.mp3', start: 56.37 });

  const B = [0, 2.6, 6.6, 12.4, 14, 20, 21.6, 27.4, 32];
  const END = B[8];
  const S = ['#s1', '#s1b', '#s2', '#s2b', '#s3', '#s4', '#s5', '#s6', '#s7', '#s8'];
  const AT = [0, 1.3, 2.6, 4.6, 6.6, 12.4, 14, 20, 21.6, 27.4, END];

  tl.fromTo('#g1', { x: 0, y: 0 }, { x: 420, y: 760, duration: END, ease: 'sine.inOut' }, 0)
    .fromTo('#g2', { x: 0, y: 0 }, { x: -380, y: -620, duration: END, ease: 'sine.inOut' }, 0)
    .fromTo('#g3', { x: 0, y: 0 }, { x: 260, y: -380, duration: END, ease: 'sine.inOut' }, 0);

  const bar = $('#bar');
  for (let i = 0; i < 8; i++) { const e = document.createElement('i'); e.innerHTML = '<b></b>'; bar.appendChild(e); }
  $$('#bar b').forEach((b, i) => tl.fromTo(b, { scaleX: 0 }, { scaleX: 1, duration: B[i + 1] - B[i], ease: 'none' }, B[i]));

  // tez kesmalar + har sahnada kamera siljishi
  S.forEach((id, i) => {
    tl.set(id, { opacity: 1 }, AT[i]);
    if (i < S.length - 1) tl.set(id, { opacity: 0 }, AT[i + 1]);
    if (i) tl.fromTo(id, { scale: 1.14, filter: 'blur(16px)' }, { scale: 1, filter: 'blur(0px)', duration: .45 }, AT[i]);
    tl.fromTo(id, { y: 70 }, { y: -90, duration: AT[i + 1] - AT[i], ease: 'none', immediateRender: false }, AT[i]);
    if (i) fx(i % 2 ? 'whip' : 'whoosh', AT[i] - .05, .5);
  });

  const pill = $('#pill');
  const caps = [[.1, 'Spred — <u>yashirin xarajat</u>'], [2.7, 'Har savdoda <u>ikki narx</u>'], [6.7, '<u>Bid</u> va <u>Ask</u>'], [12.5, 'Eng xavflisi <u>oldinda</u>'],
    [14.1, 'Spred = <u>Ask − Bid</u>'], [20.1, 'Oxirgisi <u>eng qimmati</u>'], [21.7, 'Yangilikda <u>kengayadi</u>']];
  tl.fromTo(pill, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .4 }, .1);
  caps.forEach(([t, h]) => tl.set(pill, { innerHTML: h }, t).fromTo(pill, { scale: .92 }, { scale: 1, duration: .35, immediateRender: false }, t));
  tl.to(pill, { opacity: 0, y: 30, duration: .3, ease: 'power2.out' }, 27.4);

  // 1. hook: «−2 pips» urilib tushadi
  tl.fromTo('#s1 .neg', { scale: 3, opacity: 0, filter: 'blur(24px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: .45 }, 0)
    .fromTo('#s1 .kick', { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: .4 }, .15)
    .fromTo('#s1 .q', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: .4 }, .45);
  tl.fromTo('#s1 .neg', { scale: 1 }, { scale: 1.08, duration: 1.3, ease: 'none', immediateRender: false }, .45);
  fx('whip', 0, .7); fx('pop', .45, .6);

  // 1b. shisha 3D logo aylanib to'xtaydi + yaltirash
  const a1 = 1.3;
  tl.fromTo('#s1b .glogo', { rotationY: 70, rotationX: 18, scale: 1.6 }, { rotationY: -12, rotationX: 6, scale: 1, duration: .8 }, a1)
    .to('#s1b .glogo', { rotationY: 10, duration: .5, ease: 'sine.inOut' }, a1 + .8)
    .fromTo('#s1b .cap', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: .4 }, a1 + .3);
  tl.fromTo('#s1b .shine', { backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0', duration: .9, ease: 'power2.inOut' }, a1 + .2);
  fx('chime', a1 + .1, .6);

  // 2. hisoblagich 0 → 2 (ref-16)
  const a2 = 2.6; const c2 = { v: 0 };
  tl.fromTo('#s2 .t', { opacity: 0, y: -50 }, { opacity: 1, y: 0, duration: .4 }, a2 + .05)
    .fromTo(c2, { v: 0 }, { v: 2, duration: .7, ease: 'power2.out', onUpdate() { $('#s2 .n').textContent = Math.round(c2.v); } }, a2 + .2)
    .fromTo('#s2 .cnt', { scale: .6 }, { scale: 1, duration: .6 }, a2 + .2)
    .fromTo('#s2 .t2', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .4 }, a2 + .6)
    .fromTo('#s2 .c1', { x: -500, rotation: -20 }, { x: 0, rotation: -6, duration: .5 }, a2 + .9)
    .fromTo('#s2 .c2', { x: 500, rotation: 20 }, { x: 0, rotation: 6, duration: .5 }, a2 + 1.1);
  fx('click', a2 + .2, .6); fx('pop', a2 + .9, .5); fx('pop', a2 + 1.1, .5);

  // 2b. shisha telefon: buyurtmalar kitobi jonli
  const a3 = 4.6;
  tl.fromTo('#s2b .phone', { y: 500, rotationY: -40 }, { y: 0, rotationY: -22, duration: .7 }, a3)
    .fromTo('#s2b .phone', { rotationZ: 4 }, { rotationZ: -2, duration: 2, ease: 'none', immediateRender: false }, a3)
    .fromTo('#s2b .lv', { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: .35, stagger: .06 }, a3 + .3)
    .fromTo('#s2b .mid', { scaleX: 0 }, { scaleX: 1, duration: .4 }, a3 + .8);
  $$('#s2b .lv i').forEach((b, i) => tl.fromTo(b, { scaleX: 1 }, { scaleX: .7 + (i % 3) * .15, transformOrigin: '100% 50%', duration: .4, yoyo: true, repeat: 3, ease: 'sine.inOut', immediateRender: false }, a3 + .4 + i * .05));
  fx('type', a3 + .3, .4);

  // umumiy sarlavha
  const head = (id, a) => tl.fromTo(id + ' .num', { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: .4 }, a + .05)
    .fromTo(id + ' .ttl', { opacity: 0, y: 70, filter: 'blur(14px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .5 }, a + .15);

  // 3. Bid va Ask kartalari
  const a4 = 6.6; head('#s3', a4);
  tl.fromTo('#s3 .bid', { x: -600, rotationY: 50 }, { x: 0, rotationY: 14, duration: .6 }, a4 + .5)
    .fromTo('#s3 .ask', { x: 600, rotationY: -50 }, { x: 0, rotationY: -14, duration: .6 }, a4 + 1.6)
    .fromTo('#s3 .duo', { scale: 1 }, { scale: 1.08, duration: 5.8, ease: 'none' }, a4)
    .fromTo('#s3 .bid', { y: 0 }, { y: -30, duration: 1.2, yoyo: true, repeat: 3, ease: 'sine.inOut', immediateRender: false }, a4 + 1.1)
    .fromTo('#s3 .ask', { y: 0 }, { y: 30, duration: 1.2, yoyo: true, repeat: 3, ease: 'sine.inOut', immediateRender: false }, a4 + 2.2)
    .fromTo('#s3 .note', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .45 }, a4 + 3);
  fx('whoosh', a4 + .5, .5); fx('whoosh', a4 + 1.6, .5); fx('chime', a4 + 3, .4);

  // teaserlar
  const tease = (id, a) => {
    tl.fromTo(id + ' .a', { opacity: 0, filter: 'blur(20px)', scale: 1.2 }, { opacity: 1, filter: 'blur(0px)', scale: 1, duration: .45 }, a + .05)
      .fromTo(id + ' .b', { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: .45 }, a + .4)
      .fromTo(id + ' .b span', { opacity: 0 }, { opacity: 1, duration: .3 }, a + .6);
    fx('click', a + .4, .5);
  };
  tease('#s4', 12.4); tease('#s6', 20);

  // 5. Spred = Ask − Bid: chiziqlar ajraladi, hisoblagich 0 → 2 pips
  const a5 = 14; head('#s5', a5); const c5 = { v: 0 };
  tl.fromTo('#s5 .ln.ask', { x: -400, opacity: 0 }, { x: 0, opacity: 1, duration: .5 }, a5 + .5)
    .fromTo('#s5 .ln.bid', { x: 400, opacity: 0 }, { x: 0, opacity: 1, duration: .5 }, a5 + .8)
    .fromTo('#s5 .gap', { height: 0 }, { height: 120, duration: .6 }, a5 + 1.4)
    .fromTo('#s5 .gap i', { scaleY: 0 }, { scaleY: 1, duration: .5 }, a5 + 1.6)
    .fromTo('#s5 .big', { opacity: 0, scale: .6 }, { opacity: 1, scale: 1, duration: .5 }, a5 + 2.1)
    .fromTo(c5, { v: 0 }, { v: 2, duration: 1, ease: 'power2.out', onUpdate() { $('#s5 .big .n').textContent = Math.round(c5.v); } }, a5 + 2.1)
    .fromTo('#s5 .big', { y: 0 }, { y: -40, duration: 3.9, ease: 'none', immediateRender: false }, a5 + 2.1)
    .fromTo('#s5 .note', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .45 }, a5 + 3.4)
    .fromTo('#s5 .eq', { rotationX: 0 }, { rotationX: 14, transformPerspective: 1600, duration: 6, ease: 'none' }, a5);
  fx('whoosh', a5 + .5, .4); fx('pop', a5 + 1.4, .5); fx('ding', a5 + 2.1, .6); fx('click', a5 + 3.4, .4);

  // 7. qachon kengayadi: chiziqlar kengayadi
  const a7 = 21.6; head('#s7', a7);
  $$('#s7 .rw').forEach((r, i) => {
    const t = a7 + .5 + i * 1.3;
    tl.fromTo(r, { opacity: 0, x: i % 2 ? 300 : -300 }, { opacity: 1, x: 0, duration: .5 }, t)
      .fromTo(r.querySelector('.sp i'), { scaleX: .12 }, { scaleX: .85, duration: .9, ease: 'power3.out' }, t + .35);
    fx('whoosh', t, .4); fx('pop', t + .35, .4);
  });
  tl.fromTo('#s7 .rows', { scale: 1 }, { scale: 1.05, duration: 5.8, ease: 'none' }, a7);

  // 8. yakun
  const a8 = 27.4; const cur = '#s8 .cur';
  tl.fromTo('#s8 .glogo', { rotationY: 80, scale: .4 }, { rotationY: 0, scale: 1, duration: .7 }, a8)
    .fromTo('#s8 .glogo', { rotationY: 0 }, { rotationY: 14, duration: 1.2, yoyo: true, repeat: 2, ease: 'sine.inOut', immediateRender: false }, a8 + .7)
    .fromTo('#s8 .shine', { backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0', duration: .8, ease: 'power2.inOut' }, a8 + .4)
    .fromTo('#s8 .name', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: .45 }, a8 + .2)
    .fromTo('#s8 .eb, #s8 .tg', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .4, stagger: .1 }, a8 + .35)
    .fromTo(cur, { x: 300, y: 500, opacity: 0 }, { x: 0, y: -200, opacity: 1, duration: .5, ease: 'power3.out' }, a8 + .8)
    .fromTo('#s8 .sub', { scale: 1 }, { scale: .95, duration: .08, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, a8 + 1.35)
    .set('#s8 .sub', { textContent: "Obuna bo'ldingiz ✓" }, a8 + 1.45)
    .to(cur, { y: -50, duration: .35, ease: 'power3.inOut' }, a8 + 1.6)
    .fromTo('#s8 .like svg', { scale: 1 }, { scale: 1.4, duration: .15, yoyo: true, repeat: 1, ease: 'power2.out', immediateRender: false }, a8 + 2)
    .to(cur, { y: 210, duration: .4, ease: 'power3.inOut' }, a8 + 2.3)
    .fromTo('#s8 .save', { scale: 1 }, { scale: .95, duration: .08, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, a8 + 2.75)
    .set('#s8 .save', { textContent: 'Saqlandi ✓' }, a8 + 2.85)
    .to({}, { duration: .01 }, END);
  fx('chime', a8 + .1, .6); fx('click', a8 + 1.35, .8); fx('pop', a8 + 2, .8); fx('click', a8 + 2.75, .8);

  window.__timelines['film'] = tl;
})();
