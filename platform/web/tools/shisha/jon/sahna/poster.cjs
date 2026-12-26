// Zaxira rasmlar: jonivorning tinch holati (ui/beast.ts sahnasi rasmdan shu holatda davom etadi) → public/ui/art/{bull,bear}-{kun,tun}.webp. Ishlatish: node sahna/poster.cjs
const fs = require('fs'), path = require('path'), ochish = require('./sahna.cjs'), ART = path.resolve(__dirname, '../../../../public/ui/art'), REST = 1.41;
(async () => {
  const { page, close } = await ochish({ width: 400, height: 400 });
  for (const kind of ['bull', 'bear']) for (const skin of ['light', 'dark']) {
    const url = await page.evaluate(async ({ kind, skin, REST }) => {
      const { BeastPainter, OVER, poseAt } = window.B, P = (window.P ??= new BeastPainter()), S = 1200;
      await P.load(kind, skin); P.resize(Math.round(S * OVER)); P.draw(kind, skin, poseAt(kind, { t: REST, run: 0, stride: 0, act: null, u: 0 }));
      const m = (P.canvas.width - S) / 2, c = document.createElement('canvas'); c.width = c.height = 400;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(P.canvas, m, m, S, S, 0, 0, 400, 400);
      return c.toDataURL('image/webp', 0.6);
    }, { kind, skin, REST });
    const f = path.join(ART, `${kind}-${skin === 'dark' ? 'tun' : 'kun'}.webp`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(path.basename(f), fs.statSync(f).size);
  }
  await close();
})();
