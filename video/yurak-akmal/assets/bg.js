// ApexTrader fon: harakatlanuvchi sham grafigi + tiker lenta + zarrachalar (deterministik, seek-safe)
window.APEXBG = function (tl, dur, opt = {}) {
  const film = document.getElementById('film');
  const box = document.createElement('div'); box.id = 'bgx';
  box.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  film.insertBefore(box, film.firstChild);
  let seed = opt.seed || 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // sham grafigi
  const N = 70, cw = 44, W = N * cw; let p = 900; let svg = `<svg width="${W}" height="1920" viewBox="0 0 ${W} 1920" style="position:absolute;left:0;top:0">`;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const o = p; const c = o + (rnd() - .48) * 120; const hi = Math.min(o, c) - rnd() * 60; const lo = Math.max(o, c) + rnd() * 60;
    const up = c < o; const col = up ? '#0ECB81' : '#F6465D'; const x = i * cw + 8;
    svg += `<line x1="${x + 13}" y1="${hi}" x2="${x + 13}" y2="${lo}" stroke="${col}" stroke-width="3"/><rect x="${x}" y="${Math.min(o, c)}" width="26" height="${Math.max(6, Math.abs(c - o))}" rx="3" fill="${col}"/>`;
    pts.push(`${x + 13},${c}`); p = Math.max(500, Math.min(1400, c));
  }
  svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="#FCD535" stroke-width="4" opacity=".5"/></svg>`;
  const ch = document.createElement('div'); ch.id = 'bgchart'; ch.innerHTML = svg;
  ch.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:1920px;opacity:${opt.chartOpacity ?? .16}`;
  box.appendChild(ch);
  // vinyetka
  const vg = document.createElement('div');
  vg.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%, rgba(11,14,17,0) 0%, rgba(11,14,17,.55) 70%, #0B0E11 100%)';
  box.appendChild(vg);
  // tiker lenta
  const T = ['BTC ▲', 'ETH ▼', 'SOL ▲', 'BNB ▲', 'XRP ▼', 'DOGE ▲', 'TON ▲', 'ADA ▼', 'AVAX ▲', 'LINK ▲'];
  const tk = document.createElement('div'); tk.id = 'bgtick';
  tk.style.cssText = 'position:absolute;left:0;top:118px;white-space:nowrap;font:800 30px Onest,sans-serif;color:rgba(255,255,255,.28);letter-spacing:.08em';
  tk.innerHTML = Array(4).fill(T.map((t) => `<span style="margin-right:60px;color:${t.includes('▲') ? 'rgba(14,203,129,.55)' : 'rgba(246,70,93,.55)'}">${t}</span>`).join('')).join('');
  box.appendChild(tk);
  // zarrachalar
  const pz = document.createElement('div'); pz.id = 'bgpart'; pz.style.cssText = 'position:absolute;inset:0';
  let h = ''; for (let i = 0; i < 34; i++) { const s = 4 + rnd() * 8; h += `<i style="position:absolute;left:${rnd() * 1080}px;top:${300 + rnd() * 1800}px;width:${s}px;height:${s}px;border-radius:50%;background:#FCD535;opacity:${.15 + rnd() * .35};box-shadow:0 0 ${s * 3}px #FCD535"></i>`; }
  pz.innerHTML = h; box.appendChild(pz);
  tl.fromTo('#bgchart', { x: 0 }, { x: -(W - 1080), duration: dur, ease: 'none' }, 0)
    .fromTo('#bgtick', { x: 0 }, { x: -1400, duration: dur, ease: 'none' }, 0)
    .fromTo('#bgpart i', { y: 0 }, { y: (i) => -500 - (i % 5) * 160, duration: dur, ease: 'none' }, 0);
  return box;
};
