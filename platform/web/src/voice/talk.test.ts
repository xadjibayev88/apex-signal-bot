import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Talk as TalkT } from './talk';

/** Soxta dunyo: mikrofon bo'laklarini qo'lda beramiz, Google o'rnida o'zimiz javob qaytaramiz. */
const RATE = 16000, FRAME = 640; // 40 ms
let hear: ((x: Float32Array, rate: number) => void) | null, micOn: boolean;
vi.mock('./mic', () => ({
  asking: () => null, warm: () => true, restMic: () => { hear = null; micOn = false; },
  openMic: async (f: typeof hear) => { hear = f; micOn = true; return { stop: () => { if (hear === f) { hear = null; micOn = false; } } }; },
}));
vi.mock('../engine/uisound', () => ({ audioCtx: () => null }));
vi.mock('../nx/aiStore', () => ({ loadTurns: () => [], saveTurns: () => undefined }));
vi.mock('../i18n', () => ({ currentLang: () => 'uz', tr: (s: string) => s }));
const ask = vi.fn(async (_q: string, _h: unknown, on: (d: string) => void) => on('Yozma javob'));
vi.mock('../nx/aiApi', async (real) => ({ ...(await real<object>()), askApex: (...a: Parameters<typeof ask>) => ask(...a) }));

class Ws {
  static OPEN = 1;
  static all: Ws[] = [];
  readyState = 1;
  sent: { setup?: unknown; realtimeInput?: Record<string, unknown>; toolResponse?: { functionResponses: { name: string }[] } }[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code: number }) => void;
  constructor(public url: string) { Ws.all.push(this); setTimeout(() => this.onopen?.(), 1); }
  send(s: string) { this.sent.push(JSON.parse(s)); }
  close() { this.readyState = 3; }
  get(m: object) { this.onmessage?.({ data: JSON.stringify(m) }); }
  /** Yuborilganlarning qisqa ro'yxati: «boshlandi», ovoz bo'laklari soni, «tugadi». */
  flow(): (string | number)[] {
    const out: (string | number)[] = [];
    for (const m of this.sent) {
      const r = m.realtimeInput;
      if (r?.activityStart) out.push('boshlandi');
      if (r?.activityEnd) out.push('tugadi');
      if (r?.audio) { if (typeof out[out.length - 1] === 'number') (out[out.length - 1] as number)++; else out.push(1); }
      if (r?.text) out.push(`matn: ${r.text as string}`);
    }
    return out;
  }
}
const ws = () => Ws.all[Ws.all.length - 1];
const tick = (ms = 5) => vi.advanceTimersByTimeAsync(ms);
const SOUND = { serverContent: { modelTurn: { parts: [{ inlineData: { data: Buffer.from(new Int16Array(2400).buffer).toString('base64') } }] }, outputTranscription: { text: 'Bitkoin qirq to\'qqiz ming dollar.' } } };
const price = (id: string, coin = 'BTC', more = {}) => ({ toolCall: { functionCalls: [{ id, name: 'price', args: { coin, ...more } }] } });

let talk: TalkT, tokens: Record<string, unknown>[], reply: (n: number) => { status: number; body: object };
async function frames(n: number, loud: boolean) {
  for (let i = 0; i < n; i++) { hear?.(new Float32Array(FRAME).fill(loud ? 0.2 : 0.0005), RATE); await tick(40); }
}
async function link() { await tick(); ws().get({ setupComplete: {} }); await tick(); }

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  Ws.all = []; tokens = []; ask.mockClear();
  reply = (n) => ({ status: 200, body: { token: `t${n}`, url: 'wss://generativelanguage.googleapis.com/x', setup: {}, session: `s${n}`, model: ['gemini-live-1', 'gemini-3.8-live', 'gemini-4-live'][n] ?? 'oxirgi' } });
  vi.stubGlobal('WebSocket', Ws);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }));
  vi.stubGlobal('navigator', { sendBeacon: () => true });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.stubGlobal('fetch', vi.fn(async (url: string, o?: { body: string }) => {
    if (url.includes('/api/know/')) return { ok: true, json: async () => ({ say: { price_now_usd: 49345 }, card: { sym: 'BTC', name: 'Bitcoin', price: 49345, change: -18.7, span: new URLSearchParams(url.split('?')[1]).get('period') ?? 'day', high: 2, low: 1, line: [2, 1], at: null } }) };
    tokens.push(JSON.parse(o!.body));
    const r = reply(tokens.length - 1);
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  }));
  const { Talk } = await import('./talk');
  talk = new Talk();
});
afterEach(() => { talk.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('jonli suhbat dvigateli', () => {
  it('gap tugagach savol tez ketadi, bir lahzalik shovqin kutishni cho\'zmaydi', async () => {
    talk.start(true);
    await link();
    await frames(12, true);
    await frames(8, false); await frames(1, true); await frames(6, false);
    expect(ws().flow()).toContain('boshlandi');
    expect(talk.snap.phase).toBe('listen'); // hali 620 ms jimlik to'lmagan
    await frames(6, false);
    expect(talk.snap.phase).toBe('think');
    expect(ws().flow().slice(-1)).toEqual(['tugadi']);
  });

  it('nafas rostlab davom etilsa — bitta savol, bitta karta, birinchi bo\'shliq xato emas', async () => {
    talk.start(true);
    await link();
    await frames(12, true); await frames(17, false);
    expect(talk.snap.phase).toBe('think');
    ws().get(price('1'));                               // AI yarim savolga vosita chaqirdi
    await frames(8, true);                              // odam gapini davom ettirdi
    expect(talk.snap.phase).toBe('listen');
    ws().get({ serverContent: { turnComplete: true } }); // yarim savolning bo'sh yakuni
    await frames(6, true); await frames(17, false);
    expect(ws().flow().filter((x) => typeof x === 'string')).toEqual(['boshlandi', 'tugadi', 'boshlandi', 'tugadi']);
    ws().get(price('2', 'BTC', { period: 'month' }));
    await tick(400);
    ws().get(SOUND);
    expect(talk.snap.phase).toBe('speak');
    expect(talk.snap.trouble).toBeNull();
    expect(talk.snap.cards).toHaveLength(1);
    expect(talk.snap.cards[0]).toMatchObject({ kind: 'price', about: 'BTC', state: 'done', folded: false, data: { span: 'month' } });
    expect(micOn).toBe(false);                          // AI gapira boshladi: quloq yopildi
  });

  it('jim turilsa quloq o\'zi yopiladi, javob kutiladi', async () => {
    talk.start(true);
    await link();
    await frames(12, true); await frames(17, false);
    expect(micOn).toBe(true);
    await frames(46, false);
    expect(micOn).toBe(false);
    expect(talk.snap.phase).toBe('think');
  });

  it('Google modelni cheklasa, savol zaxira model bilan boshidan qaytariladi', async () => {
    talk.start(true);
    await link();
    await frames(12, true); await frames(17, false);
    const n = ws().flow()[1];
    ws().get({ serverContent: { inputTranscription: { text: 'Bitkoin narxi' } } });
    ws().onclose?.({ code: 1011 });
    await link();
    expect(Ws.all).toHaveLength(2);
    expect(tokens[1]).toMatchObject({ skip: ['gemini-live-1'], busy: 'gemini-live-1', why: 1011 });
    expect(ws().flow()).toEqual(['boshlandi', n, 'tugadi']); // hamma ovoz yana ketdi
    expect(talk.snap.you).toBe('');                          // yozuv ikki marta takrorlanmaydi
    ws().onclose?.({ code: 1011 });
    await link();
    expect(tokens[2]).toMatchObject({ skip: ['gemini-live-1', 'gemini-3.8-live'], busy: 'gemini-3.8-live' });
    ws().get(SOUND);
    expect(talk.snap.phase).toBe('speak');
  });

  it('model jim qolsa ham boshqasi bilan qaytariladi, lekin serverga «band» deyilmaydi', async () => {
    talk.start(false, 'Bitkoin narxi?');
    await link();
    expect(ws().flow()).toEqual(['matn: Bitkoin narxi?']);
    await tick(7000);
    await link();
    expect(tokens[1].skip).toEqual(['gemini-live-1']);
    expect(tokens[1].busy).toBeUndefined();
    expect(ws().flow()).toEqual(['matn: Bitkoin narxi?']);
  });

  /** Oddiy ovozli rejim serveri: savol matni, javob va har gapning ovozi. */
  function plain(talkBody: object, say = true) {
    const base = globalThis.fetch as unknown as (u: string, o?: { body: string }) => Promise<unknown>, said: string[] = [], asked: { audio: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, o?: { body: string }) => {
      if (url.endsWith('/talk')) { asked.push(JSON.parse(o!.body)); return { ok: !('code' in talkBody), json: async () => talkBody }; }
      if (url.endsWith('/say')) { said.push(JSON.parse(o!.body).text); return { ok: say, arrayBuffer: async () => new ArrayBuffer(44 + 4800) }; }
      return base(url, o);
    }));
    return { said, asked };
  }
  const HEARD = { heard: 'Bitkoin narxi qancha?', text: "Bitkoin hozir sakson yetti ming dollar atrofida. Bir oyda narx biroz tushgan, lekin bozor hali ham tinch.", cards: [{ kind: 'price', sym: 'BTC', name: 'Bitcoin', price: 87000 }] };

  it('soatlik vaqt tugadi: suhbat to\'xtamaydi, oddiy ovozli rejimda davom etadi', async () => {
    const { said, asked } = plain(HEARD);
    reply = () => ({ status: 429, body: { code: 'limit', message: 'Vaqt tugadi' } });
    talk.start(true);
    await tick(10);
    expect(talk.snap).toMatchObject({ phase: 'listen', trouble: null });
    await frames(12, true); await frames(17, false);
    await tick(20);
    expect(asked).toHaveLength(1);
    expect(asked[0].audio.length).toBeGreaterThan(10_000);
    expect(talk.snap).toMatchObject({ phase: 'speak', you: HEARD.heard, ai: HEARD.text });
    expect(talk.snap.cards.map((c) => [c.kind, c.about, c.state])).toEqual([['price', 'BTC', 'done']]);
    expect(said).toHaveLength(2);
    expect(Ws.all).toHaveLength(0);
    talk.pause(); talk.start(true); // keyingi savol ham darhol oddiy rejimda: server jonli kalit uchun qayta bezovta qilinmaydi
    await tick(10);
    expect(tokens).toHaveLength(1);
    await tick(5 * 60_000 + 1000);
    talk.quit(); talk.start(true);
    await tick(10);
    expect(tokens).toHaveLength(2); // besh daqiqadan keyin jonli rejim yana sinaladi
  });

  it('hamma jonli model band: yozma savolga ham javob ovoz bilan keladi', async () => {
    const { said } = plain(HEARD);
    ask.mockImplementationOnce(async (_q, _h, on) => on('Bozor hozir tinch va narxlar bir joyda turibdi.'));
    reply = () => ({ status: 503, body: { code: 'busy', message: 'Hozir band' } });
    talk.start(false, 'Bitkoin narxi?');
    await tick(20);
    expect(said).toEqual(['Bozor hozir tinch va narxlar bir joyda turibdi.']);
    expect(talk.snap.phase).toBe('speak');
  });

  it('oddiy rejimda ovoz yo\'q bo\'lsa javob yozuv bo\'lib qoladi, server band bo\'lsa sababi aytiladi', async () => {
    plain(HEARD, false);
    reply = () => ({ status: 503, body: { code: 'busy' } });
    talk.start(true);
    await frames(12, true); await frames(17, false); await tick(20);
    expect(talk.snap).toMatchObject({ phase: 'speak', ai: HEARD.text });
    plain({ code: 'limit', message: 'Savollar soni tugadi' });
    talk.start(true);
    await frames(12, true); await frames(17, false); await tick(20);
    expect(talk.snap).toMatchObject({ phase: 'idle', trouble: 'limit', note: 'Savollar soni tugadi' });
  });

  it('gaplar to\'g\'ri bo\'linadi va o\'zbekcha javob taniladi', async () => {
    const { isUzbek, sentences } = await import('./spare');
    expect(sentences('Ha. Bitkoin hozir 87.4 ming dollar turibdi. Bir oyda narx biroz tushgan.')).toEqual(['Ha. Bitkoin hozir 87.4 ming dollar turibdi.', 'Bir oyda narx biroz tushgan.']);
    expect(isUzbek(HEARD.text)).toBe(true);
    expect(isUzbek('Bitcoin is trading around eighty seven thousand dollars.')).toBe(false);
    expect(isUzbek('Биткоин сейчас стоит восемьдесят семь тысяч.')).toBe(false);
    expect(isUzbek('Bitcoin şu anda seksen yedi bin dolar civarında.')).toBe(false);
  });

  it('server foydalanuvchining soatini biladi: «bir oy oldin», «ertalab» shundan hisoblanadi', async () => {
    talk.start(true);
    await link();
    expect(tokens[0].tz).toBe(0 - new Date().getTimezoneOffset());
  });

  it('bosib turib gapirishda qo\'yib yuborilgan zahoti ketadi va mikrofon yopiladi', async () => {
    talk.start(false);
    await link();
    await frames(12, true);
    talk.stop();
    await tick(200);
    expect(ws().flow().slice(-1)).toEqual(['tugadi']);
    expect(micOn).toBe(false);
  });
});
