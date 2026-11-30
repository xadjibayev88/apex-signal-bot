/* Liquid Glass (GoTopic/Voila uslubi), sirpanuvchi tabletka va bosish effekti.
   - Shisha: backdrop-filter blur + SVG feDisplacementMap; chetda orqadagi tasvir linzadek egiladi,
     R/G/B kanallar biroz farqli egilib kamalak chet beradi. Faqat Chromium'da (Android, Telegram Android) to'liq,
     boshqalarda oddiy tiniq blur qoladi.
   - Tabletka: faol bo'lim ostidagi gradient tabletka cho'zilib sirpanadi (transform — GPU, qotmaydi).
   - Bosish: tugma prujinadek siqiladi, barmoq tekkan joydan to'lqin taraladi. */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ua = navigator.userAgent;
  const canRefract = !/iPhone|iPad|iPod|CriOS|FxiOS|Firefox\//.test(ua) && /Chrome\/|Chromium\/|Edg\//.test(ua) &&
    !!(window.CSS && (CSS.supports('backdrop-filter', 'url(#a)') || CSS.supports('-webkit-backdrop-filter', 'url(#a)')));

  // ---------------------------------------------------------------- displacement map (SDF, ichkariga yo'nalgan)
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function mapUrl(w, h, radius, bezel) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); if (!ctx) return null;
    const img = ctx.createImageData(w, h), px = img.data;
    const r = Math.min(radius, w / 2, h / 2), hx = w / 2 - r, hy = h / 2 - r;
    const sx = Math.max(0, w / 2 - h / 2), sy = Math.max(0, h / 2 - w / 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, cx = x + .5 - w / 2, cy = y + .5 - h / 2;
      const qx = Math.abs(cx) - hx, qy = Math.abs(cy) - hy;
      const d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
      let R = 128, G = 128;
      if (d <= 0 && d >= -bezel) {
        const t = sm(-bezel, 0, d);
        const dx = Math.max(-sx, Math.min(sx, cx)) - cx, dy = Math.max(-sy, Math.min(sy, cy)) - cy, len = Math.hypot(dx, dy);
        if (len > 1e-6) { R = 128 + t * dx * 127 / len; G = 128 + t * dy * 127 / len; }
      }
      px[i] = R; px[i + 1] = G; px[i + 2] = 128; px[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  let uid = 0;
  function glass(el, opts) {
    if (!el || el.querySelector(':scope > .lg-refract')) return;
    const layer = document.createElement('span'); layer.className = 'lg-refract'; layer.setAttribute('aria-hidden', 'true');
    el.prepend(layer); el.classList.add('lg-on');
    const blur = opts.blur, base = `blur(${blur}px) saturate(1.6) brightness(1.06)`;
    const set = f => { layer.style.backdropFilter = f; layer.style.webkitBackdropFilter = f; };
    set(base);
    if (!canRefract) return;
    const id = 'lgf' + (++uid);
    let lastW = 0, lastH = 0;
    const build = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (w < 8 || h < 8 || (Math.abs(w - lastW) < 8 && Math.abs(h - lastH) < 8)) return;
      lastW = w; lastH = h;
      const b = Math.min(opts.bezel, h / 2 - 1), scale = Math.round(2 * b / 1.5 * .85);
      const href = mapUrl(w, h, Math.min(opts.radius, h / 2), b); if (!href) return;
      const old = document.getElementById(id); if (old) old.closest('svg').remove();
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
      svg.style.cssText = 'position:absolute;overflow:hidden';
      svg.innerHTML = `<defs><filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse">
<feImage result="map" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" href="${href}"/>
<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale * 1.04}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
<feColorMatrix in="dg" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>
<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale * 1.08}" xChannelSelector="R" yChannelSelector="G" result="db"/>
<feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/></filter></defs>`;
      layer.appendChild(svg);
      set(`blur(${blur}px) url(#${id}) saturate(1.6) brightness(1.06)`);
    };
    build();
    let t = 0;
    if ('ResizeObserver' in window) new ResizeObserver(() => { clearTimeout(t); t = setTimeout(build, 250); }).observe(el);
  }
  function glassAll() {
    glass(document.querySelector('.tabbar'), { radius: 30, bezel: 22, blur: .5 });
    glass(document.querySelector('.appbar'), { radius: 31, bezel: 20, blur: .5 });
  }

  // ---------------------------------------------------------------- sirpanuvchi tabletka
  function pill(animate) {
    const bar = document.querySelector('.tabbar'); if (!bar) return;
    const links = [...bar.querySelectorAll('a[href]')];
    let p = bar.querySelector(':scope > .tab-pill');
    if (!p) { p = document.createElement('span'); p.className = 'tab-pill'; p.setAttribute('aria-hidden', 'true'); p.innerHTML = '<span class="tab-pill-body"></span>'; bar.appendChild(p); }
    const i = links.findIndex(a => a.classList.contains('on'));
    if (i < 0) { p.style.opacity = '0'; return; }
    const a = links[i], prev = p.dataset.i === undefined ? -1 : +p.dataset.i;
    if (!animate || prev < 0 || reduce) p.style.transition = 'none';
    p.style.opacity = '1'; p.style.width = a.offsetWidth + 'px';
    p.style.transform = `translateX(${a.offsetLeft}px)`;
    if (prev >= 0 && prev !== i && animate && !reduce) {
      p.style.setProperty('--dir', i > prev ? 1 : -1);
      const b = p.firstChild; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    }
    void p.offsetWidth; p.style.transition = '';
    p.dataset.i = i;
    try { sessionStorage.setItem('apex-tab-i', i); } catch (e) { /* storage yo'q */ }
  }
  function pillFirst() {
    // to'liq yuklanishda: oldingi bo'lim joyidan yangisiga sirpanib kiradi
    const bar = document.querySelector('.tabbar'); if (!bar) return;
    let prev = -1; try { prev = +(sessionStorage.getItem('apex-tab-i') ?? -1); } catch (e) { /* */ }
    const links = [...bar.querySelectorAll('a[href]')], i = links.findIndex(a => a.classList.contains('on'));
    if (prev >= 0 && prev < links.length && prev !== i && i >= 0) {
      links.forEach((a, k) => a.classList.toggle('on', k === prev)); pill(false);
      links.forEach((a, k) => a.classList.toggle('on', k === i)); requestAnimationFrame(() => pill(true));
    } else pill(false);
  }
  window.apexPill = pill;

  // ---------------------------------------------------------------- bosish: prujina + to'lqin
  const PRESS = '.btn,.chip,.item,.act,.tabbar a,.btn-pay,.ax-go,.ax-sbtn,.iconbtn,.sendbtn,.plan-card,.ch-pick,.avatar,.brand';
  document.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const el = e.target.closest && e.target.closest(PRESS); if (!el || el.disabled) return;
    el.classList.add('pressing');
    if (reduce || el.closest('.tabbar')) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    const w = document.createElement('span'); w.className = 'tap-wave';
    w.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('has-wave'); el.appendChild(w);
    setTimeout(() => w.remove(), 650);
  }, { passive: true });
  const release = () => document.querySelectorAll('.pressing').forEach(x => x.classList.remove('pressing'));
  ['pointerup', 'pointercancel', 'pointerleave', 'dragstart'].forEach(ev => document.addEventListener(ev, release, { passive: true }));
  addEventListener('scroll', release, { passive: true });

  glassAll(); pillFirst();
  window.apexGlass = glassAll;
  addEventListener('resize', () => pill(false));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => pill(false));
})();
