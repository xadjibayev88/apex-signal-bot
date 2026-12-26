// Harakatni kadrma-kadr ko'rish: node sahna/rasm.cjs chiqish.png '[{"kind":"bull","skin":"light","t":1,"act":"paw","u":0.3},{"kind":"bear","skin":"dark","run":1,"stride":0.5}]' [tomon px] [ustun]
const ochish = require('./sahna.cjs'), [out, list, box = '300', cols = '4'] = process.argv.slice(2);
(async () => {
  const L = JSON.parse(list), B = +box, C = +cols, cell = Math.round(B * 1.4), { page, close } = await ochish({ width: cell * C, height: cell * Math.ceil(L.length / C) });
  await page.evaluate(async ({ L, B, C, cell }) => {
    document.body.style.cssText = `margin:0;display:grid;grid-template-columns:repeat(${C},${cell}px)`;
    const { BeastPainter, OVER, poseAt } = window.B, P = new BeastPainter(), S = Math.round(B * OVER);
    for (const q of L) {
      const skin = q.skin ?? 'light', d = document.createElement('div'); d.className = 'c'; d.style.cssText = `width:${cell}px;height:${cell}px;background-image:url(ui/fon-${skin === 'dark' ? 'tun' : 'kun'}.webp)`;
      await P.load(q.kind, skin); P.resize(S); P.draw(q.kind, skin, poseAt(q.kind, { t: 0, run: 0, stride: 0, act: null, u: 0, ...q }));
      const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(P.canvas, 0, 0); c.style.cssText = `left:${(cell - S) / 2}px;top:${(cell - S) / 2}px`; d.append(c); document.body.append(d);
    }
  }, { L, B, C, cell });
  await page.waitForTimeout(300); await page.screenshot({ path: out }); await close();
})();
