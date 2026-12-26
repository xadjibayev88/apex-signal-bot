// Harakatni kadrma-kadr ko'rish: node sahna/rasm.cjs chiqish.png '[…]' [tomon px] [ustun]. Har kadr yo tayyor holat, yo ilovadagidek sahna:
//   {"kind":"bull","skin":"light","t":1,"act":"paw","u":0.3}     — bitta harakatning bitta lahzasi (buqa, ayiq)
//   {"kind":"rocket","at":1.2,"from":200,"poke":0.8,"run":0}     — `at` soniyadagi ko'rinish: o'ngdan `from` px dan kiradi, `poke` da bosiladi, `run` da ekranni tark etadi
const ochish = require('./sahna.cjs'), [out, list, box = '300', cols = '4'] = process.argv.slice(2);
(async () => {
  const L = JSON.parse(list), B = +box, C = +cols, cell = Math.round(B * 1.4), { page, close } = await ochish({ width: cell * C, height: cell * Math.ceil(L.length / C) });
  await page.evaluate(async ({ L, B, C, cell }) => {
    document.body.style.cssText = `margin:0;display:grid;grid-template-columns:repeat(${C},${cell}px)`;
    const { BeastPainter, OVER, RIGS, bones, poseAt, life } = window.B, P = new BeastPainter(), S = Math.round(B * OVER), F = 1 / 60;
    for (const q of L) {
      const skin = q.skin ?? 'light', d = document.createElement('div'); d.className = 'c'; d.style.cssText = `width:${cell}px;height:${cell}px;background-image:url(ui/fon-${skin === 'dark' ? 'tun' : 'kun'}.webp)`;
      let mats, glow, lift = 0, at = '';
      if (q.at !== undefined) {
        const l = life(q.kind, q.from ?? 0); let t = 0, hit = false;
        for (; t < q.at - F / 2; t += F) { if (q.poke !== undefined && !hit && t >= q.poke) { hit = true; l.poke(0); } l.step(F, B, q.run !== undefined && t >= q.run); }
        const { x, y, scale, alpha } = l.place; mats = l.mats; glow = l.glow; lift = Math.max(0, -y / B); at = `transform:translate(${x}px,${y}px) scale(${scale});opacity:${alpha};`;
      } else mats = bones(RIGS[q.kind], poseAt(q.kind, { t: 0, run: 0, stride: 0, act: null, u: 0, ...q }), new Float32Array(Object.keys(RIGS[q.kind]).length * 12));
      await Promise.all([P.light(skin), P.model(q.kind)]); P.resize(S); P.draw(q.kind, skin, mats, glow, S, lift);
      const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(P.canvas, 0, 0); c.style.cssText = `${at}left:${(cell - S) / 2}px;top:${(cell - S) / 2}px`; d.append(c); document.body.append(d);
    }
  }, { L, B, C, cell });
  await page.waitForTimeout(300); await page.screenshot({ path: out }); await close();
})();
