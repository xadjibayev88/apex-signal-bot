// Motion kit helpers — MOTION.md §3–§4: expo ease-out in (0.35–0.6 s), power3.in out (0.25–0.4 s), no bouncy ease.
window.KIT = function (tl, VO) {
  const K = {};
  K.w = (t) => t + VO;                        // voice word time -> film time
  K.SFX = []; window.__sfx = K.SFX;
  K.fx = (f, t, g = 1) => K.SFX.push([f, +t.toFixed(3), g]);
  K.show = (id, a, b) => { tl.set(id, { opacity: 1 }, a); if (b != null) tl.set(id, { opacity: 0 }, b); };
  K.out = (id, at, v = { yPercent: -14, filter: 'blur(16px)' }) => tl.fromTo(id, { yPercent: 0, filter: 'blur(0px)', scale: 1 }, { ...v, duration: .3, ease: 'power3.in', immediateRender: false }, at - .3);
  K.inn = (id, at) => tl.fromTo(id, { yPercent: 14, filter: 'blur(16px)' }, { yPercent: 0, filter: 'blur(0px)', duration: .5 }, at);
  K.rise = (sel, at, st = .12) => tl.fromTo(sel, { yPercent: 140 }, { yPercent: 0, duration: .55, stagger: st }, at);
  K.drift = (sel, at, dur, y = -60) => tl.fromTo(sel, { y: 0 }, { y, duration: dur, ease: 'none', immediateRender: false }, at);
  K.glows = (dur) => tl.fromTo('#g1', { x: 0, y: 0 }, { x: 300, y: 600, duration: dur, ease: 'sine.inOut' }, 0)
    .fromTo('#g2', { x: 0, y: 0 }, { x: -260, y: -500, duration: dur, ease: 'sine.inOut' }, 0)
    .fromTo('#g3', { x: 0, y: 0 }, { x: 260, y: -300, duration: dur, ease: 'sine.inOut' }, 0);
  K.floats = (sel, at, dur) => tl.fromTo(sel, { y: 0, rotation: 0 }, { y: (i) => -360 - i * 60, rotation: (i) => (i % 2 ? 25 : -25), duration: dur, ease: 'none' }, at);
  K.tap = (sel, at) => tl.fromTo(sel, { scale: 1 }, { scale: .95, duration: .08, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, at);
  K.split = (el, text, cls = '') => { el.innerHTML = [...text].map((c) => c === ' ' ? ' ' : `<span class="mask"><span class="${cls}">${c}</span></span>`).join(''); };
  return K;
};
