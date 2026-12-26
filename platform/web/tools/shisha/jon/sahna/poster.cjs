// Zaxira rasmlar: shaklning tinch holati (jonli sahna rasmdan shu holatda davom etadi) → public/ui/art/<nom>-{kun,tun}.webp
// Ishlatish: node sahna/poster.cjs [bull,coin,…]
const fs = require('fs'), path = require('path'), ochish = require('./sahna.cjs'), ART = path.resolve(__dirname, '../../../../public/ui/art'), list = (process.argv[2] || 'bull,bear,rocket,coin,shield,candles,arrow,gem,stack,plug').split(',');
(async () => {
  const { page, close } = await ochish({ width: 400, height: 400 });
  for (const kind of list) for (const skin of ['light', 'dark']) {
    const url = await page.evaluate(async ({ kind, skin }) => {
      const { BeastPainter, OVER, life } = window.B, P = (window.P ??= new BeastPainter()), S = 1200, l = life(kind, 0);
      l.step(0, 176, false); await Promise.all([P.light(skin), P.model(kind)]); P.resize(Math.round(S * OVER)); P.draw(kind, skin, l.mats, l.glow);
      const m = (P.canvas.width - S) / 2, c = document.createElement('canvas'); c.width = c.height = 400;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(P.canvas, m, m, S, S, 0, 0, 400, 400);
      return c.toDataURL('image/webp', 0.6);
    }, { kind, skin });
    const f = path.join(ART, `${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(path.basename(f), fs.statSync(f).size);
  }
  await close();
})();
