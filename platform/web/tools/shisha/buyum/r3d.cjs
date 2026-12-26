// node r3d.cjs <sahifa.html> <query> <chiqish.png> <o'lcham>
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const T = { html: 'text/html', js: 'text/javascript', png: 'image/png', webp: 'image/webp' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/three/') ? path.join('/home/user/safar-ai/node_modules/three', u.slice(7)) : path.join('/tmp/claude-0/shisha/3d', u);
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); });
});
(async () => {
  await new Promise((k) => srv.listen(0, k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const jobs = [];
  for (let i = 2; i < process.argv.length; i += 4) jobs.push(process.argv.slice(i, i + 4));
  for (const [page, query, out, size] of jobs) {
    const p = await b.newPage({ viewport: { width: +size, height: +size } });
    p.on('pageerror', (e) => console.log('XATO', e.message));
    p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/' + page + '?w=' + size + '&' + query);
    await p.waitForFunction(() => document.title === 'tayyor', null, { timeout: 90000 });
    await p.screenshot({ path: out, omitBackground: true });
    console.log(out);
    await p.close();
  }
  await b.close();
  srv.close();
})();
