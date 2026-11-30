/* Kabinet: Binance futures balansi (har 20 soniyada yangilanadi) */
(() => {
  const card = document.querySelector('[data-balance]'); if (!card) return;
  const $ = id => document.getElementById(id);
  const f = v => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : v.toFixed(2)).replace(/,/g, ' ');
  const sign = v => (v > 0 ? '+' : '') + f(v);
  async function load() {
    if (!card.isConnected || document.hidden) return;
    let d;
    try { d = await (await fetch('/api/balance', { credentials: 'same-origin' })).json(); } catch (e) { return; }
    if (!card.isConnected) return;
    if (!d.connected) {
      $('balEq').textContent = '0.00'; $('balMode').textContent = 'ulanmagan'; $('balConnect').hidden = false; return;
    }
    if (!d.ok) { $('balErr').hidden = false; $('balErr').textContent = 'Binance javob bermadi: ' + (d.error || ''); return; }
    $('balErr').hidden = true;
    $('balMode').textContent = d.testnet ? 'testnet' : 'real'; $('balMode').className = 'pill ' + (d.testnet ? 'paper' : 'live');
    if (window.apexOdo) window.apexOdo($('balEq'), f(d.equity)); else $('balEq').textContent = f(d.equity);
    $('balAv').textContent = f(d.available);
    $('balPn').textContent = sign(d.upnl); $('balPn').className = 'num ' + (d.upnl >= 0 ? 'up' : 'down');
    $('balPc').textContent = d.positions.length;
    const box = $('balPos'); box.textContent = '';
    d.positions.forEach(p => {
      const r = document.createElement('div'); r.className = 'bal-p';
      r.innerHTML = '<b></b><span class="pill"></span><span class="num m"></span><span class="num pnl"></span>';
      r.children[0].textContent = p.symbol.replace(/USDT$/, '');
      r.children[1].textContent = p.side + ' ' + p.lev + 'x'; r.children[1].classList.add(p.side === 'LONG' ? 'win' : 'loss');
      r.children[2].textContent = (+p.entry.toPrecision(6)) + ' → ' + (+p.mark.toPrecision(6));
      r.children[3].textContent = sign(p.pnl); r.children[3].classList.add(p.pnl >= 0 ? 'up' : 'down');
      box.appendChild(r);
    });
  }
  load(); setInterval(load, 20000);
})();
