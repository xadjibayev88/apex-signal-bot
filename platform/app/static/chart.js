/* Tahlil grafigi: TradingView Lightweight Charts (Canvas, yengil) + server tahlili */
(() => {
  const el = document.getElementById('chart'); if (!el || !window.LightweightCharts) return;
  const $ = s => document.querySelector(s);
  const LC = window.LightweightCharts;
  const dark = document.documentElement.dataset.theme !== 'light';
  const txt = dark ? '#8C92AC' : '#6A6E80', grid = dark ? 'rgba(255,255,255,.05)' : 'rgba(10,10,20,.06)';
  const chart = LC.createChart(el, {
    autoSize: true,
    layout: { background: { type: 'solid', color: 'transparent' }, textColor: txt, fontFamily: 'Inter Tight, system-ui, sans-serif', fontSize: 11 },
    grid: { vertLines: { color: grid }, horzLines: { color: grid } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: .08, bottom: .22 } },
    timeScale: { borderVisible: false, timeVisible: true, rightOffset: 4, barSpacing: 7 },
    crosshair: { mode: LC.CrosshairMode.Normal },
    handleScale: { axisPressedMouseMove: false },
  });
  const candles = chart.addCandlestickSeries({ upColor: '#00FF87', downColor: '#F2995D', borderVisible: false, wickUpColor: '#00FF87', wickDownColor: '#F2995D' });
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('v').applyOptions({ scaleMargins: { top: .82, bottom: 0 } });
  const line = c => chart.addLineSeries({ color: c, lineWidth: 1.5, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
  const e20 = line('#60EFFF'), e50 = line('#C5A3FF'), e200 = line('#F2995D');
  let lines = [];

  const fmt = v => v == null ? '—' : v < 1 ? (+v.toPrecision(4)).toString() : v.toLocaleString('en-US', { maximumFractionDigits: v < 100 ? 4 : 2 }).replace(/,/g, ' ');
  let sym = el.dataset.symbol, tf = el.dataset.tf, timer;

  async function load(first) {
    $('#chLoad').hidden = false;
    try {
      const r = await fetch(`/api/chart?symbol=${sym}&tf=${tf}`); const d = await r.json();
      if (!el.isConnected) return;   // foydalanuvchi boshqa sahifaga o'tib ketgan
      if (d.error) throw new Error(d.error);
      const pf = { type: 'price', precision: d.price < 1 ? 6 : d.price < 100 ? 4 : 2, minMove: d.price < 1 ? 1e-6 : d.price < 100 ? 1e-4 : .01 };
      candles.applyOptions({ priceFormat: pf });
      candles.setData(d.candles); vol.setData(d.volume); e20.setData(d.ema20); e50.setData(d.ema50); e200.setData(d.ema200);
      lines.forEach(l => candles.removePriceLine(l)); lines = [];
      if (d.support) lines.push(candles.createPriceLine({ price: d.support, color: '#00FF87', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: 'S' }));
      if (d.resistance) lines.push(candles.createPriceLine({ price: d.resistance, color: '#F2995D', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: 'R' }));
      if (first) chart.timeScale().setVisibleLogicalRange({ from: d.candles.length - 90, to: d.candles.length + 3 });
      $('#chPx').textContent = fmt(d.price);
      const v = $('#chV'); v.hidden = false;
      $('#vTf').textContent = tf.toUpperCase(); $('#vText').textContent = d.verdict;
      $('#vText').className = 'ch-vbig ' + (d.score > 0 ? 'up' : d.score < 0 ? 'down' : '');
      $('#vGauge').style.setProperty('--g', ((d.score + 4) / 8 * 100).toFixed(0) + '%');
      $('#vRsi').textContent = d.rsi; $('#vAtr').textContent = d.atr_pct + '%';
      $('#vSup').textContent = fmt(d.support); $('#vRes').textContent = fmt(d.resistance);
      const ul = $('#vNotes'); ul.textContent = ''; d.notes.forEach(n => { const li = document.createElement('li'); li.textContent = n; ul.appendChild(li); });
    } catch (e) { if (window.apexToast) window.apexToast(e.message || 'Grafik ochilmadi', 3000); }
    if (el.isConnected) $('#chLoad').hidden = true;
  }
  load(true);
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(false); }, 30000);

  document.querySelectorAll('[data-tf]').forEach(b => b.addEventListener('click', () => {
    tf = b.dataset.tf; document.querySelectorAll('[data-tf]').forEach(x => x.classList.toggle('on', x === b));
    history.replaceState(null, '', `/chart?symbol=${sym}&tf=${tf}`); load(true);
  }));
  const q = $('[data-symq]');
  q && q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    document.querySelectorAll('[data-syms] a').forEach(a => { a.hidden = v && !a.dataset.n.includes(v); });
  });
})();
