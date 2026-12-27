// O'zbekcha ovoz jarayoni (app/uzvoice.py ishga tushiradi). Kirish va chiqish — har qatorda bitta JSON:
//   {id, text, manner} → {id, wav: base64} yoki {id, error}. Xotirasi (~240 MB) faqat suhbat paytida band.
import { writeFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { createInterface } from 'node:readline';
import { Gapiring, wav } from './engine.mjs';

try { writeFileSync('/proc/self/oom_score_adj', '1000'); } catch { /* xotira yetmasa birinchi shu to'xtasin */ }
try { setPriority(10); } catch { /* ruxsat yo'q */ } // savdo mexanizmi va sayt doim ovozdan oldin
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const tts = await Gapiring.load({ base: process.env.UZ_VOICE_DIR, threads: 1 });
const queue = [];
let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  for (let job; (job = queue.shift()); ) {
    if (Date.now() - job.at > 12_000) { out({ id: job.id, error: 'kech' }); continue; }
    try {
      out({ id: job.id, wav: Buffer.from(wav(await tts.speak(job.text, { voice: 'm1', role: 'assistant', manner: job.manner }))).toString('base64') });
    } catch (e) {
      out({ id: job.id, error: String(e?.message ?? e).slice(0, 200) });
    }
  }
  busy = false;
}
const lines = createInterface({ input: process.stdin });
lines.on('line', (l) => { try { queue.push({ ...JSON.parse(l), at: Date.now() }); void pump(); } catch { /* buzuq qator */ } });
lines.on('close', () => process.exit(0));
out({ ready: true });
