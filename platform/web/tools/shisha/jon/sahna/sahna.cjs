// Jonivorlarni ilovasiz chizish: dev.ts ni yig'adi, public/ui ni beradi, brauzerni ochadi. → { page, close }
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { buildSync } = require('esbuild');
const PUB = path.resolve(__dirname, '../../../../public'), TYPE = { '.webp': 'image/webp', '.bin': 'application/octet-stream' };
module.exports = async (viewport) => {
  const js = buildSync({ entryPoints: [path.join(__dirname, 'dev.ts')], bundle: true, write: false, logLevel: 'warning' }).outputFiles[0].text;
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/' || u === '/dev.js') { s.writeHead(200, { 'content-type': u === '/' ? 'text/html' : 'text/javascript' }); return s.end(u === '/' ? '<!doctype html><meta charset=utf8><style>.c{position:relative;overflow:hidden;background-size:cover}.c canvas{position:absolute}</style><body><script src=dev.js></script>' : js); }
    fs.readFile(path.join(PUB, path.normalize(u)), (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(u)] ?? 'application/octet-stream' }); s.end(d); });
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await b.newPage({ viewport });
  page.on('console', (m) => m.type() === 'error' && console.log('KONSOL', m.text().slice(0, 300))); page.on('pageerror', (e) => console.log('XATO', e.message.slice(0, 600)));
  await page.goto(`http://localhost:${srv.address().port}/`);
  return { page, close: async () => { await b.close(); srv.close(); } };
};
