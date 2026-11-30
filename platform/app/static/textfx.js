/* Text Effects (Typewriter, Text Scramble, Blur Reveal, Marker Highlight) va Sliding Pill */
(() => {
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Text Scramble: sarlavha tasodifiy belgilardan so'zga aylanadi (faqat matn tugunlari, ichki ranglar saqlanadi)
  const CH = 'ABCDEFGHJKLMNOPQRSTUVWXYZ#%&$@0123456789';
  function scramble(el) {
    const nodes = [];
    const walk = n => { if (n.nodeType === 3) { if (n.textContent.trim()) nodes.push(n); } else n.childNodes.forEach(walk); };
    walk(el);
    const finals = nodes.map(n => n.textContent);
    const longest = Math.max(...finals.map(t => t.length), 0);
    let f = 0;
    (function tick() {
      const done = Math.floor(f / 2);
      nodes.forEach((n, k) => {
        n.textContent = [...finals[k]].map((c, i) => (c === ' ' || i < done - k * 2) ? c : CH[Math.floor(Math.random() * CH.length)]).join('');
      });
      if (done - nodes.length * 2 < longest) { f++; requestAnimationFrame(tick); }
      else nodes.forEach((n, k) => { n.textContent = finals[k]; });
    })();
  }
  if (!reduce) $$('[data-scramble]').forEach(el => setTimeout(() => scramble(el), 150));

  // Typewriter: harflar birma-bir chiqadi
  $$('[data-type]').forEach(el => {
    if (reduce) return;
    const text = el.textContent.trim();
    el.textContent = '';
    const out = document.createElement('span'), caret = document.createElement('span');
    caret.className = 'tw-caret'; el.append(out, caret);
    let i = 0;
    const step = () => { out.textContent = text.slice(0, ++i); if (i < text.length) setTimeout(step, 24 + Math.random() * 30); };
    setTimeout(step, 500);
  });

  // Blur Reveal: so'zlar xiralikdan chiqadi
  $$('[data-blur-words]').forEach(el => {
    el.classList.add('blur-words');
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w, i) => `<span style="transition-delay:${i * 70}ms">${w}</span>`).join(' ');
    setTimeout(() => el.classList.add('in'), 200);
  });

  // Marker Highlight
  $$('.marker').forEach(m => setTimeout(() => m.classList.add('in'), 300));

  // Sliding Pill: pastki menyuda faol bo'lim belgisi oldingi joyidan yangisiga sirpanadi
  const bar = document.querySelector('.tabbar');
  const on = bar && bar.querySelector('a.on:not(.fab)');
  if (!on) return;
  const sl = document.createElement('span'); sl.className = 'slider'; bar.prepend(sl);
  const place = a => { sl.style.left = a.offsetLeft + 'px'; sl.style.width = a.offsetWidth + 'px'; };
  let prev = null;
  try { prev = sessionStorage.getItem('apex-tab'); sessionStorage.setItem('apex-tab', on.getAttribute('href')); } catch (e) { /* storage yo'q */ }
  const from = prev && bar.querySelector(`a[href="${prev}"]:not(.fab)`);
  sl.style.transition = 'none'; place(from || on); void sl.offsetWidth; sl.style.transition = '';
  requestAnimationFrame(() => place(on));
})();
