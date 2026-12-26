// Apex AI tomchisining tayyor rasmlari jonli shaderning o'zidan olinadi (src/ui/dropPaint.ts, POSTER lahzasi): jonlisi rasm o'rniga
// chiqqanda almashgani bilinmaydi. node tools/shisha/tomchi.cjs  → public/ui/tomchi.webp (oyna), public/ui/tomchi-sm.webp (menyu, kirish)
const path = require('path'), fs = require('fs'), W = path.resolve(__dirname, '../..'), es = require(W + '/node_modules/esbuild'), { chromium } = require('playwright');
const OUT = [['tomchi', 640, 1, 0.9], ['tomchi-sm', 240, 0, 0.92]];
(async () => {
  const js = es.buildSync({ entryPoints: [W + '/src/ui/dropPaint.ts'], bundle: true, write: false, format: 'iife', globalName: 'D' }).outputFiles[0].text;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
  await p.setContent('<body></body>'); await p.addScriptTag({ content: js });
  for (const [name, px, big, q] of OUT) {
    const url = await p.evaluate(async ({ px, big, q }) => { // tuval tomchidan 14% keng: rasmga faqat tomchi qirqib olinadi
      const SS = 2, full = Math.round(px * D.CANVAS * SS), cv = document.createElement('canvas'), P = await D.DropPainter.make(cv, true);
      P.resize(full); P.draw({ ...D.POSTER, zoom: big ? 1 : D.SMALL_ZOOM });
      const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const cut = (full - px * SS) / 2;
      x.drawImage(cv, cut, cut, px * SS, px * SS, 0, 0, px, px); return c.toDataURL('image/webp', q);
    }, { px, big, q });
    const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(`${W}/public/ui/${name}.webp`, buf); console.log(name, px, buf.length);
  }
  await b.close();
})();
