/* textpath.js — "Text on path" effekti (egasi bergan After Effects paneli asosida, HTML/SVG + GSAP uchun).
   So'zlar chiziq (SVG path) bo'ylab orqadan sirpanib kelib o'z joyiga o'tiradi; *yulduzcha* ichidagi so'z
   katta va urg'u rangida chiqadi. Sakrash yo'q (MOTION.md): kritik so'nuvchi prujina, overshoot bo'lmaydi.
   TOP(tl, host, { d, text, at, travel=240, settle=.8, stagger=.2, size=72, color, hl, hlScale=1.3,
                   font, weight=900, line=false, lineColor, drawLine=.6 })  -> { svg, path, words, end } */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  const spring = (p) => { const k = 6; const f = (x) => 1 - Math.exp(-k * x) * (1 + k * x); return f(p) / f(1); };
  window.TOP = function (tl, host, o) {
    const id = 'top' + (++uid);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1080 1920'); svg.setAttribute('width', '1080'); svg.setAttribute('height', '1920');
    svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('id', id); path.setAttribute('d', o.d); path.setAttribute('fill', 'none');
    path.setAttribute('stroke', o.lineColor || 'rgba(255,255,255,.25)'); path.setAttribute('stroke-width', o.lineWidth || 4);
    path.setAttribute('stroke-linecap', 'round');
    if (!o.line) path.setAttribute('stroke-opacity', '0');
    svg.appendChild(path); host.appendChild(svg);
    const L = path.getTotalLength();
    const size = o.size || 72, hs = o.hlScale || 1.3;
    const toks = o.text.split(/\s+/).filter(Boolean).map((t) => ({ hl: /^\*.*\*$/.test(t) || /^\*/.test(t), text: t.replace(/\*/g, '') }));
    // so'zlarni o'lchash
    const words = toks.map((t) => {
      const el = document.createElementNS(NS, 'text');
      el.setAttribute('font-family', o.font || 'Unbounded'); el.setAttribute('font-weight', o.weight || 900);
      el.setAttribute('font-size', t.hl ? size * hs : size); el.setAttribute('dominant-baseline', 'middle');
      el.setAttribute('fill', t.hl ? (o.hl || '#FF8FD0') : (o.color || '#fff'));
      if (o.shadow !== false) el.style.filter = 'drop-shadow(0 8px 18px rgba(0,0,0,.45))';
      const tp = document.createElementNS(NS, 'textPath');
      tp.setAttribute('href', '#' + id); tp.textContent = t.text;
      el.appendChild(tp); svg.appendChild(el);
      return { el, tp, hl: t.hl, w: el.getComputedTextLength() };
    });
    const base = words.map((x) => parseFloat(x.el.getAttribute('font-size')));
    const at = o.at || 0, travel = o.travel ?? 240, settle = o.settle || 0.8, st = o.stagger ?? 0.2;
    let fins = null;
    // o'lchash shrift yuklangandan keyin (aks holda so'zlar ustma-ust tushadi); sig'masa shrift kichrayadi
    const layout = () => {
      if (fins && fins.ok) return fins;
      words.forEach((x, k) => x.el.setAttribute('font-size', base[k]));
      const ws = words.map((x) => x.el.getComputedTextLength());
      let gap = size * 0.32, sum = ws.reduce((a, v) => a + v, 0);
      const room = L * 0.86, need = sum + gap * (words.length - 1);
      let f = 1; if (need > room) { f = room / need; words.forEach((x, k) => x.el.setAttribute('font-size', base[k] * f)); }
      let off = o.align === 'start' ? L * 0.03 : (L - (sum + gap * (words.length - 1)) * f) / 2;
      const r = ws.map((v) => { const s0 = off; off += (v + gap) * f; return s0; });
      r.ok = !document.fonts || document.fonts.status === 'loaded';
      return (fins = r);
    };
    if (o.line) { path.style.strokeDasharray = L; tl.fromTo(path, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: o.drawLine || .6, ease: 'power2.out' }, Math.max(0, at - .3)); }
    words.forEach((x, k) => {
      const t0 = at + k * st, pr = { p: 0 };
      const put = () => { const F = layout(); x.tp.setAttribute('startOffset', F[k] - travel * (1 - spring(pr.p))); };
      tl.set(x.el, { opacity: 0 }, 0);
      tl.fromTo(pr, { p: 0 }, { p: 1, duration: settle, ease: 'none', immediateRender: false, onUpdate: put, onStart: put }, t0);
      tl.fromTo(x.el, { opacity: 0 }, { opacity: 1, duration: .1, ease: 'none', immediateRender: false }, t0);
      tl.call(put, null, t0 + settle + .001);
    });
    return { svg, path, words, end: (o.at || 0) + (words.length - 1) * (o.stagger ?? 0.2) + (o.settle || 0.8) };
  };
})();
