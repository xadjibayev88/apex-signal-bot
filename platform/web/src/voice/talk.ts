// Ovozli suhbat dvigateli (Gemini Live): mikrofon → AI → ovoz va kartalar.
//  · Tomchi bir marta bosilsa — jonli suhbat: gap tugaganini o'zi biladi, javobdan keyin yana tinglaydi. Bosib turilsa — qo'yib yuborilganda javob keladi.
//  · Gapirilmaguncha hech narsa yuborilmaydi: jimlik telefonda qoladi, oldingi javob ham ekranda turadi.
//  · Savol gap tugashi bilan ketadi (QUIET_MS), lekin javob boshlanguncha quloq solib turiladi: odam nafas rostlab davom etsa, gap bitta savol bo'lib qoladi.
//  · Ulanish kechiksa gap yo'qolmaydi: ovoz yig'ib boriladi va aloqa ochilgan zahoti ketadi. Uzilsa javobsiz savol o'zi qaytariladi;
//    Google modelni cheklagan yoki model jim qolgan bo'lsa — zaxira model bilan (app/voice.py `pick`).
//  · AI gapirayotganda bosilsa — darhol jim bo'ladi. 25 soniya jimlikdan keyin aloqa yopiladi: vaqt bekorga sarflanmaydi.
//  · Jonli vaqt yoki Google limiti tugasa suhbat to'xtamaydi: savol oddiy ovozli rejimda ketadi (`spare`), jonli rejim keyinroq o'zi qayta sinaladi.
//  · Ovozga rozilik berilmagan yoki soatlik vaqt tugagan bo'lsa (`mute`), yozma savolga server matn bilan javob beradi (nx/aiApi.ts).
// Ekran — VoiceScene.tsx, server tomoni — app/voice.py.
import { currentLang, tr } from '../i18n';
import { audioCtx } from '../engine/uisound';
import { loadTurns, saveTurns } from '../nx/aiStore';
import { askApex, splitAnswer } from '../nx/aiApi';
import { fromBase64, loudness, OUT_RATE, rms, toBase64, toPcm16 } from './pcm';
import { clean, CPS, Pace, words } from './pace';
import { fillCard, openCard, restCards, type Card } from './deck';
import { askAloud, hushPhone, isUzbek, sayPhone, sayUz, sentences } from './spare';
import { asking, openMic, restMic, warm, type Mic } from './mic';
import { KIND, runTool, symOf, type Page } from './tools';

export type Phase = 'idle' | 'listen' | 'think' | 'speak';
export type Trouble = 'denied' | 'nomic' | 'limit' | 'busy' | 'net' | 'off' | 'quiet';
export interface Snap {
  phase: Phase;
  /** Foydalanuvchi gapi va AI javobi; `said` — javobning nechta belgisi aytilgan. */
  you: string; ai: string; said: number;
  cards: Card[]; trouble: Trouble | null; note: string; latched: boolean; turn: number;
  /** Mikrofon yozyapti: shundan keyin gapirsa bo'ladi. `spoke` — gap eshitildi. */
  hot: boolean; spoke: boolean;
  /** Yozma javobdagi bo'limlar: tugma bo'lib chiqadi. */
  go: string[];
}

interface Turn {
  id: number; at: number; pcm: Uint8Array[]; sent: number; begun: boolean; ended: boolean; closed: boolean;
  /** Yozma savol (tayyor savollar): ovoz o'rniga matn ketadi. */
  text: string; plain: boolean; spoke: boolean; loud: number; quiet: number; ms: number; pace: Pace; tools: number; heard: boolean; wall: number; done: boolean; page: Page | null;
  /** Necha marta qaytarildi va necha marta zaxira modelga o'tildi. */
  tries: number; swaps: number;
  /** Savol jimlikdan keyin o'zi ketgan: javob boshlanguncha davom ettirsa bo'ladi. `after` — ketgandan keyingi ovoz, `owed` — bo'lingan yarim savolning kelishi mumkin bo'lgan bo'sh yakuni. */
  soft: boolean; after: Uint8Array[]; owed: number;
}
type Token = { token?: string; url?: string; setup?: unknown; session?: string; seconds?: number; model?: string; code?: string; message?: string };
type Call = { id?: string; name: string; args?: Record<string, unknown> };
interface Msg {
  setupComplete?: unknown; goAway?: unknown; toolCall?: { functionCalls?: Call[] };
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string } }[] }; inputTranscription?: { text?: string }; outputTranscription?: { text?: string };
    interrupted?: boolean; generationComplete?: boolean; turnComplete?: boolean;
  };
}

const HOST = 'wss://generativelanguage.googleapis.com/';
const API = './api/assistant/live';
/** Oddiy rejimda shuncha turiladi, keyin jonli yana sinaladi: soatlik vaqt tugagan / Google band. */
const SPARE_LIMIT_MS = 5 * 60_000, SPARE_BUSY_MS = 90_000;
const LINK_MS = 9000, REPLY_MS = 6500, IDLE_MS = 25_000;
/** Google aloqani shu kodlar bilan uzsa, muammo modelda (cheklov, band): savol keyingi model bilan qaytariladi. */
const MODEL_DOWN = [1007, 1008, 1011, 1013], SWAPS = 4;
/** Barmoq qo'yib yuborilgach ham oxirgi bo'g'in kesilmasin. */
const TAIL_MS = 170;
const MAX_TURN_MS = 45_000;
/** Jonli suhbat: gapdan keyin shuncha jimlik — savol ketadi; umuman gapirilmasa — tinglash to'xtaydi. */
const QUIET_MS = 620, SILENT_MS = 9000;
/** Savol ketgach shuncha vaqt quloq solinadi va shuncha ovoz eshitilsa — gap davom etgan bo'ladi. */
const EAR_MS = 1700, MORE_MS = 190;
/** Shuncha ovoz — gap (qisqa taqillash yoki yo'tal emas); gap boshidan oldingi shuncha bo'lak ham saqlanadi. */
const SPEECH_MS = 120, LEAD = 14;
/** Javobdan keyin shuncha o'tib yana tinglaydi: karnaydagi oxirgi so'z mikrofonga tushmasin. */
const NEXT_MS = 320;
/** Ovozsiz javob o'qish tezligida ochiladi, soniyasiga belgi. */
const READ_CPS = 70;
/** Karta «ishlayapti» holatida kamida shuncha turadi: ko'z ilg'asin. */
const WORK_MS = 260;

export class Talk {
  snap: Snap = { phase: 'idle', you: '', ai: '', said: 0, cards: [], trouble: null, note: '', latched: false, turn: 0, hot: false, spoke: false, go: [] };
  /** Ovozli aloqa ishlatilmaydi: yozma savolga matn keladi. */
  mute = false;
  /** Ovoz balandligi 0…1 (o'zingizniki yoki AI'niki): yorug'lik va tomchi shunga qarab harakat qiladi. */
  level = 0;
  onGo?: (p: Page) => void;
  private subs = new Set<() => void>();
  private ws: WebSocket | null = null;
  private ready = false;
  private linking = false;
  private epoch = 0;
  private session = '';
  /** Shu paytgacha oddiy ovozli rejim ishlatiladi (jonli aloqa ochilmaydi). */
  private spareTill = 0;
  private breaks = 0;
  private leaving = false;
  /** Bo'lib qo'yilgan javobning kechikkan bo'laklari: `interrupted` yoki `turnComplete` kelguncha tashlanadi. */
  private stale = false;
  private tail = false;
  private turn: Turn | null = null;
  private mic: Mic | null = null;
  private micLevel = 0;
  private floor = 0.008;
  private meter: AnalyserNode | null = null;
  private wave = new Float32Array(512);
  private sources = new Set<AudioBufferSourceNode>();
  private base = 0;
  private next = 0;
  private seen = 0;
  private cardNo = 0;
  private no = 0;
  /** Jonli suhbat: javobdan keyin o'zi yana tinglaydi. */
  private free = false;
  private reader: AbortController | null = null;
  private raf = 0;
  private dead = false;
  /** Hozirgi model, shu oynada chetlab o'tiladiganlari va serverga aytiladigan «band» xabari. */
  private model = '';
  private skip = new Set<string>();
  private report: { busy?: string; why?: number } = {};
  private earTimer = 0;
  private linkTimer = 0;
  private replyTimer = 0;
  private idleTimer = 0;
  private nextTimer = 0;

  sub = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
  get = () => this.snap;
  private set(p: Partial<Snap>) { this.snap = { ...this.snap, ...p }; this.subs.forEach((f) => f()); }

  constructor() {
    document.addEventListener('visibilitychange', this.hidden);
    window.addEventListener('pagehide', this.gone);
    this.raf = requestAnimationFrame(this.tick);
  }

  // ---------- Gapirish ----------
  /** `keep` — suhbat davomi: gap boshlanguncha oldingi javob ekranda turadi. */
  start(latched = false, text = '', keep = false): void {
    if (this.dead || this.snap.phase === 'listen') return;
    audioCtx();
    this.cut();
    clearTimeout(this.idleTimer);
    clearTimeout(this.nextTimer);
    clearTimeout(this.earTimer);
    if (latched) this.free = true;
    const plain = !!text && this.mute;
    const t: Turn = { id: ++this.no, at: performance.now(), pcm: [], sent: 0, begun: false, ended: !!text, closed: false, text, plain, spoke: false, loud: 0, quiet: 0, ms: 0, pace: new Pace(), tools: 0, heard: false, wall: 0, done: false, page: null, tries: 0, swaps: 0, soft: false, after: [], owed: 0 };
    this.turn = t;
    this.seen = 0;
    if (keep) this.set({ phase: 'listen', trouble: null, note: '', latched, hot: warm(), spoke: false });
    else this.show(t, { phase: text ? 'think' : 'listen', latched, hot: warm() });
    if (plain) return void this.read(t);
    if (!text) void openMic((x, rate) => this.hear(t, x, rate), () => this.turn === t && !t.ended && !this.dead).then((m) => {
      if (typeof m === 'string') { if (this.turn === t) this.fail(m); } else if (m) this.mic = m;
    });
    if (this.leaving) this.unlink();
    if (this.ready || this.spare) this.pump(); else if (!this.linking) void this.link();
  }

  private get spare(): boolean { return Date.now() < this.spareTill; }

  /** Ekran yangi savolga bo'shaydi, oldingi kartalar yig'iladi. */
  private show(t: Turn, p: Partial<Snap>) {
    this.set({ you: t.text, ai: '', said: 0, trouble: null, note: '', turn: t.id, hot: false, spoke: false, go: [], cards: restCards(this.snap.cards), ...p });
  }

  /** Muammoni ekranda aytadi (ruxsat berilmadi va hokazo). */
  warn(trouble: Trouble | null): void { this.set({ trouble, note: '' }); }

  /** Tayyor savolni yuboradi: javob ovoz bilan keladi. */
  ask(text: string): void { this.quit(); this.start(false, text); }

  /** Yozilgan savol: javobdan keyin mikrofon o'zi yoqilmaydi. */
  write(text: string): void { this.pause(); this.ask(text); }

  /** Jonli suhbat tugadi: tinglash to'xtaydi, AI boshlagan gapini aytib bo'ladi. */
  pause(): void { this.free = false; this.quit(); }

  /** Oyna yopilyapti: tinglash ham, gap ham shu zahoti to'xtaydi (aloqani `close` uzadi). */
  still(): void { this.pause(); this.hush(); if (this.snap.phase === 'speak') this.cut(); }

  /** Tez bosib qo'yib yuborildi: tinglash davom etadi, jim bo'lganda o'zi yuboradi. */
  latch(): void { this.free = true; if (this.snap.phase === 'listen') this.set({ latched: true }); }

  /** Tinglab turganda bosib turildi: endi savol qo'yib yuborilganda tugaydi. */
  hold(): void {
    const t = this.turn;
    if (!t || this.snap.phase !== 'listen') return;
    if (!t.spoke) t.ms = 0;
    this.set({ latched: false });
  }

  /** Tinglashni to'xtatadi, aytilgani yuborilmaydi. */
  quit(): void { clearTimeout(this.nextTimer); if (this.snap.phase === 'listen') this.scrap(null); }

  /** `auto` — odam jim bo'ldi: savol darhol ketadi, quloq esa yana biroz ochiq turadi. */
  stop(auto = false): void {
    const t = this.turn;
    if (!t || this.snap.phase !== 'listen') return;
    audioCtx(); // barmoq ko'tarildi — brauzer endi ovoz chalishga aniq ruxsat beradi
    if (t.ms < 250) return this.latch(); // mikrofon kech ochildi: savol yo'qolmasin, tinglashda davom etadi
    if (!t.spoke && t.ms < 1500) return this.scrap('quiet');
    if (this.snap.turn !== t.id) this.show(t, {});
    this.set({ phase: 'think', latched: false });
    if (!auto) return void window.setTimeout(() => { t.ended = true; if (this.turn === t) { this.hush(); this.pump(); } }, TAIL_MS);
    t.ended = t.soft = true;
    t.loud = this.micLevel = 0;
    t.after = [];
    this.earTimer = window.setTimeout(() => this.deaf(t), EAR_MS);
    this.pump();
  }

  /** Quloq yopildi: savol to'liq, endi faqat javob kutiladi. */
  private deaf(t: Turn) {
    clearTimeout(this.earTimer);
    if (this.turn !== t || !t.soft) return;
    t.soft = false;
    t.after = [];
    this.hush();
  }

  /** Savol ketgan, javob hali boshlanmagan: gap davom etsa, oradagi jimlik bilan birga o'sha savolga qo'shiladi. */
  private more(t: Turn, pcm: Uint8Array) {
    if (!t.soft || this.snap.phase !== 'think') return;
    t.after.push(pcm);
    if (t.loud < MORE_MS) return;
    clearTimeout(this.earTimer);
    this.awaitReply(false);
    this.reader?.abort();
    t.pcm.push(...t.after);
    t.after = [];
    if (t.closed) { t.begun = false; t.owed++; }
    t.ended = t.closed = t.soft = false;
    t.quiet = t.tools = 0;
    this.set({ phase: 'listen', latched: true, hot: true, spoke: true });
    this.pump();
  }

  private hear(t: Turn, x: Float32Array, rate: number) {
    if (this.turn !== t) return;
    const v = rms(x), ms = (x.length / rate) * 1000;
    this.floor = v < this.floor ? this.floor * 0.7 + v * 0.3 : this.floor + (v - this.floor) * 0.004;
    const loud = v > Math.max(0.011, this.floor * 2.8);
    t.loud = loud ? t.loud + ms : Math.max(0, t.loud - ms);
    if (t.ended) return this.more(t, toPcm16(x, rate));
    this.micLevel = loudness(v);
    t.ms += ms;
    t.quiet = loud ? Math.max(0, t.quiet - ms * 3) : t.quiet + ms; // bir lahzalik shovqin kutishni boshidan boshlamaydi
    t.pcm.push(toPcm16(x, rate));
    if (!this.snap.hot) this.set({ hot: true });
    if (!t.spoke && t.loud >= SPEECH_MS) {
      t.spoke = true;
      if (this.snap.turn !== t.id) this.show(t, { hot: true, spoke: true }); else this.set({ spoke: true });
    }
    if (this.snap.latched && !t.spoke && !t.begun && t.pcm.length > LEAD) t.pcm.shift();
    this.pump();
    if (this.snap.phase !== 'listen') return;
    if (t.ms > MAX_TURN_MS || (this.snap.latched && t.spoke && t.quiet > QUIET_MS)) this.stop(this.snap.latched);
    else if (this.snap.latched && !t.spoke && t.ms > SILENT_MS) this.scrap(null);
  }

  /** Mikrofonni o'chirib qo'yadi (oqimning o'zi qachon yopilishi — voice/mic.ts). */
  private hush() { this.mic?.stop(); this.mic = null; this.micLevel = 0; }

  /** Navbatdagi ovozni yuboradi. Qayta ulanganda `sent` nolga tushadi — savol boshidan ketadi. */
  private pump() {
    const t = this.turn;
    if (!t || t.closed || t.plain) return;
    if (this.spare && !this.ready) {
      if (t.ended) { t.closed = true; void this.aside(t); }
      return;
    }
    if (!this.ready) { // oddiy rejim muddati gap paytida tugagan bo'lsa ham savol yo'qolmaydi
      if (t.ended && !this.linking) void this.link();
      return;
    }
    if (!t.begun && !t.spoke && !t.ended) return; // jimlik yuborilmaydi
    if (t.text) { this.send({ realtimeInput: { text: t.text } }); t.begun = t.closed = true; this.awaitReply(true); return; }
    if (!t.begun) { this.send({ realtimeInput: { activityStart: {} } }); t.begun = true; }
    while (t.sent < t.pcm.length) this.send({ realtimeInput: { audio: { data: toBase64(t.pcm[t.sent++]), mimeType: 'audio/pcm;rate=16000' } } });
    if (!t.ended) return;
    this.send({ realtimeInput: { activityEnd: {} } });
    t.closed = true;
    this.awaitReply(true);
  }

  private send(o: unknown) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o)); }

  // ---------- Aloqa ----------
  private async link(): Promise<void> {
    const epoch = ++this.epoch, mine = () => epoch === this.epoch && !this.dead;
    this.linking = true;
    let tok: Token;
    try {
      const r = await fetch(API, {
        method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ lang: currentLang(), tz: -new Date().getTimezoneOffset(), skip: [...this.skip], ...this.report, history: loadTurns().slice(-8).map((t) => ({ role: t.role, text: t.text.slice(0, 500) })) }),
      });
      this.report = {};
      tok = (await r.json().catch(() => ({}))) as Token;
      if (!mine()) { if (tok.session) this.release(tok.session); return; }
      if (!r.ok || !tok.token || !tok.url?.startsWith(HOST)) {
        this.skip.clear();
        return this.fail(tok.code === 'limit' || tok.code === 'rate' ? 'limit' : tok.code === 'no_key' ? 'off' : tok.code === 'busy' ? 'busy' : 'net', tok.message);
      }
    } catch {
      if (mine()) this.fail('net');
      return;
    }
    this.session = tok.session ?? '';
    this.model = tok.model ?? '';
    const ws = new WebSocket(`${tok.url}?access_token=${encodeURIComponent(tok.token)}`), utf = new TextDecoder();
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ setup: tok.setup }));
    ws.onmessage = (e) => {
      if (!mine()) return;
      try { this.receive(JSON.parse(typeof e.data === 'string' ? e.data : utf.decode(e.data as ArrayBuffer)) as Msg); } catch { /* tushunarsiz xabar */ }
    };
    ws.onclose = (e) => { if (mine()) this.lost(e.code); };
    this.linkTimer = window.setTimeout(() => { if (mine() && !this.ready) { this.unlink(); this.lost(); } }, LINK_MS);
  }

  /** Aloqani yopadi va serverga faqat ulangan vaqtni hisoblashni aytadi. */
  private unlink() {
    this.epoch++;
    clearTimeout(this.linkTimer);
    clearTimeout(this.replyTimer);
    this.ready = this.linking = this.leaving = this.stale = this.tail = false;
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(1000); } catch { /* yopilgan */ }
    this.release(this.session);
    this.session = '';
  }

  private release(session: string) {
    if (!session) return;
    const body = new Blob([JSON.stringify({ session })], { type: 'application/json' });
    try { if (!navigator.sendBeacon?.(`${API}/end`, body)) void fetch(`${API}/end`, { method: 'POST', body, keepalive: true }).catch(() => undefined); } catch { /* server vaqtni o'zi yopadi */ }
  }

  /** Aloqa uzildi: javobsiz savol o'zi qaytariladi. Model cheklangan bo'lsa — keyingisi bilan, server ham buni biladi. */
  private lost(code = 0) {
    const down = MODEL_DOWN.includes(code), t = this.turn, { phase } = this.snap;
    if (down && this.model) { this.skip.add(this.model); this.report = { busy: this.model, why: code }; }
    this.unlink();
    if (!t || phase === 'idle' || t.plain) return;
    if (phase === 'speak') { t.pace.end(); t.done = true; return; } // kelgan joyigacha aytib tugatadi
    if (down ? ++t.swaps > SWAPS : phase === 'think' ? t.tries++ > 0 : this.breaks++ > 1) return this.fail(down ? 'busy' : 'net');
    t.begun = t.closed = false;
    t.sent = t.tools = t.owed = 0;
    if (!t.text && this.snap.turn === t.id) this.set({ you: '' }); // ovoz boshidan ketadi, yozuvi ham boshidan keladi
    void this.link();
  }

  /** Model jim qoldi: savol boshqa model bilan qaytariladi. */
  private stuck = () => { if (this.model) this.skip.add(this.model); this.lost(); };

  private awaitReply(on: boolean) {
    clearTimeout(this.replyTimer);
    if (on) this.replyTimer = window.setTimeout(this.stuck, REPLY_MS);
  }

  private receive(m: Msg) {
    if (m.setupComplete) { clearTimeout(this.linkTimer); this.ready = true; this.linking = this.mute = false; this.pump(); return; }
    if (m.goAway) { this.leaving = true; return; } // shu javobdan keyin yangi aloqa ochiladi
    if (m.toolCall?.functionCalls) { if (!this.stale) m.toolCall.functionCalls.forEach((f) => void this.tool(f)); return; }
    const sc = m.serverContent, t = this.turn;
    if (!sc || !t) return;
    if (sc.inputTranscription?.text && !t.text) this.set({ you: clean(this.snap.you + sc.inputTranscription.text).trimStart().slice(-400) });
    if (this.stale) {
      if (sc.interrupted) { this.stale = false; this.tail = !sc.turnComplete; } else if (sc.turnComplete) this.stale = false;
      return;
    }
    if (this.tail && sc.turnComplete) { this.tail = false; return; }
    if (this.snap.phase === 'listen' || this.snap.phase === 'idle') return;
    for (const p of sc.modelTurn?.parts ?? []) if (p.inlineData?.data) this.play(t, fromBase64(p.inlineData.data));
    if (sc.outputTranscription?.text) {
      t.pace.add(sc.outputTranscription.text);
      t.pace.text = clean(t.pace.text).trimStart();
      this.set({ ai: t.pace.text });
    }
    if (sc.generationComplete || sc.turnComplete) t.pace.end();
    if (!sc.turnComplete) return;
    if (t.heard) t.done = true;
    else if (t.owed > 0) t.owed--; // bo'lingan yarim savolning bo'sh yakuni
    else if (!t.tools) this.scrap('quiet'); // AI hech narsa eshitmadi
  }

  // ---------- Vositalar ----------
  private async tool(f: Call) {
    const t = this.turn, epoch = this.epoch, kind = KIND[f.name], from = performance.now();
    if (!t) return;
    let id = 0;
    t.tools++;
    this.awaitReply(false);
    if (kind) {
      const next = openCard(this.snap.cards, { id: ++this.cardNo, turn: t.id, kind, about: symOf(f.args?.coin) });
      id = next.id;
      this.set({ cards: next.cards });
    }
    const r = await runTool(f.name, f.args ?? {});
    if (epoch !== this.epoch || this.turn !== t) return;
    this.send({ toolResponse: { functionResponses: [{ id: f.id, name: f.name, response: r.say }] } });
    if (!t.heard && t.closed) this.awaitReply(true);
    if (r.data?.kind === 'page') t.page = r.data.page;
    window.setTimeout(() => this.set({ cards: fillCard(this.snap.cards, id, r.data) }), Math.max(0, WORK_MS - (performance.now() - from)));
  }

  // ---------- AI ovozi ----------
  private play(t: Turn, pcm: Int16Array) {
    const ctx = audioCtx();
    if (!pcm.length) return;
    this.awaitReply(false);
    this.deaf(t);
    this.breaks = 0;
    if (!t.heard) { t.heard = true; t.wall = performance.now(); this.next = 0; this.set({ phase: 'speak' }); }
    t.pace.sound(pcm.length / OUT_RATE);
    if (!ctx) return;
    if (!this.meter) { this.meter = ctx.createAnalyser(); this.meter.fftSize = 512; this.meter.connect(ctx.destination); }
    const buf = ctx.createBuffer(1, pcm.length, OUT_RATE), ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const src = ctx.createBufferSource(), at = Math.max(ctx.currentTime + 0.05, this.next);
    src.buffer = buf;
    src.connect(this.meter);
    src.start(at);
    this.base = this.next ? this.base + at - this.next : at; // internet uzilib-ulansa matn ovozdan oldin ketmaydi
    this.next = at + buf.duration;
    this.sources.add(src);
    src.onended = () => void this.sources.delete(src);
  }

  private silence() {
    this.sources.forEach((s) => { try { s.stop(); } catch { /* tugagan */ } });
    this.sources.clear();
    this.next = 0;
    hushPhone();
  }

  /** Javobdan necha soniya eshitildi. Brauzer ovozni to'xtatib qo'ygan bo'lsa — oddiy soat bo'yicha. */
  private heardFor(t: Turn): number {
    const ctx = audioCtx();
    if (ctx?.state !== 'running' || !this.next) return (performance.now() - t.wall) / 1000;
    return Math.max(0, ctx.currentTime - this.base - (ctx.outputLatency || 0));
  }

  private tick = () => {
    this.raf = requestAnimationFrame(this.tick);
    const { phase } = this.snap, t = this.turn;
    let to = phase === 'listen' ? this.micLevel : 0;
    if (phase === 'speak' && this.meter && this.sources.size) { this.meter.getFloatTimeDomainData(this.wave); to = loudness(rms(this.wave)); }
    this.level += (to - this.level) * (to > this.level ? 0.42 : 0.12);
    if (phase !== 'speak' || !t) return;
    const at = this.heardFor(t), said = t.pace.read(at), n = words(t.pace.text).filter((w) => w.at < said).length;
    if (n !== this.seen) { this.seen = n; this.set({ said }); }
    if (t.done && at >= t.pace.secs + 0.15) this.rest();
  };

  /** Javob tugadi. */
  private rest() {
    const t = this.turn;
    this.keep(this.snap.ai);
    this.turn = null;
    this.silence();
    this.set({ phase: 'idle', said: this.snap.ai.length });
    this.nap();
    if (t?.page) return this.onGo?.(t.page);
    if (this.free) this.nextTimer = window.setTimeout(() => this.start(true, '', true), NEXT_MS);
  }

  /** Jim turilsa aloqa yopiladi. */
  private nap() {
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => this.unlink(), this.leaving ? 0 : IDLE_MS);
  }

  /** Yozma savolga matnli javob: ovozli aloqa ishlatilmaydi. */
  private async read(t: Turn): Promise<void> {
    const ctl = new AbortController();
    this.reader = ctl;
    let raw = '';
    try {
      await askApex(t.text, loadTurns(), (d) => { raw += d; }, ctl.signal);
    } catch (e) {
      if (this.turn === t) this.fail('net', (e as Error).message);
      return;
    }
    if (this.turn !== t) return;
    const { text, go } = splitAnswer(raw);
    if (!this.mute) return this.voice(t, clean(text).trim(), go, ctl);
    this.silent(t, clean(text).trim(), go);
  }

  /** Javob ovozsiz, o'qish tezligida ochiladi. */
  private silent(t: Turn, text: string, go: string[], cps = READ_CPS) {
    t.pace.add(text);
    t.pace.sound(text.length / cps);
    t.pace.end();
    t.heard = t.done = true;
    t.wall = performance.now();
    this.set({ phase: 'speak', ai: text, go });
  }

  /** Oddiy ovozli rejim: butun savol bitta so'rovda ketadi, javobni bepul ovoz o'qiydi. */
  private async aside(t: Turn): Promise<void> {
    if (t.text) return this.read(t);
    this.reader?.abort();
    const ctl = this.reader = new AbortController();
    let r;
    try { r = await askAloud(t.pcm, ctl.signal); } catch { r = { code: 'net' }; }
    if (this.turn !== t || ctl.signal.aborted) return;
    this.deaf(t);
    if (!r.text) {
      const code = r.code === 'limit' || r.code === 'quiet' || r.code === 'busy' ? r.code : 'net';
      this.scrap(code);
      return this.set({ note: code === 'quiet' ? '' : r.message ?? '' });
    }
    const { text, go } = splitAnswer(r.text);
    let { cards } = this.snap;
    for (const c of r.cards ?? []) {
      const o = openCard(cards, { id: ++this.cardNo, turn: t.id, kind: c.kind, about: 'sym' in c ? c.sym : '' });
      cards = fillCard(o.cards, o.id, c);
    }
    this.set({ you: r.heard ?? '', cards });
    await this.voice(t, clean(text).trim(), go, ctl);
  }

  /** Gaplar navbat bilan so'raladi: birinchisi aytilayotganda keyingisi tayyorlanadi. */
  private async voice(t: Turn, text: string, go: string[], ctl: AbortController): Promise<void> {
    if (!isUzbek(text)) return this.silent(t, text, go, sayPhone(text) ? CPS : READ_CPS);
    const parts = sentences(text), ask = (i: number) => (i < parts.length ? sayUz(parts[i], ctl.signal) : null);
    let next = ask(0);
    for (let i = 0; i < parts.length; i++) {
      const now = next;
      if (i === 0) next = ask(1);
      const pcm = await now;
      if (this.turn !== t || ctl.signal.aborted) return;
      if (i > 0) next = ask(i + 1);
      if (!pcm) {
        const left = parts.slice(i).join(' ');
        if (!t.heard) return this.silent(t, text, go); // ovoz yo'q: javob yozuv bo'lib qoladi
        t.pace.add(` ${left}`);
        t.pace.sound(left.length / READ_CPS);
        break;
      }
      t.pace.add(i ? ` ${parts[i]}` : parts[i]);
      this.play(t, pcm);
      this.set({ ai: t.pace.text, go });
    }
    this.set({ ai: t.pace.text });
    t.pace.end();
    t.done = true;
  }

  /** Yangi savol boshlandi: AI jim bo'ladi, aytib ulgurgani suhbatda qoladi. */
  private cut() {
    const t = this.turn;
    if (t?.closed && !t.done && this.ready) this.stale = true;
    this.reader?.abort();
    if (t && this.snap.phase === 'speak') this.keep(`${this.snap.ai.slice(0, this.snap.said).trimEnd()}…`);
    clearTimeout(this.replyTimer);
    this.silence();
  }

  private keep(answer: string) {
    if (!answer.trim()) return;
    const ts = Date.now();
    saveTurns([...loadTurns(), { role: 'user', text: this.snap.you.trim() || tr('Ovozli savol'), ts }, { role: 'bot', text: answer.trim(), ts: ts + 1 }]);
  }

  private scrap(trouble: Trouble | null) {
    if (this.turn?.begun) this.unlink();
    this.turn = null;
    this.hush();
    this.silence();
    this.set({ phase: 'idle', trouble, latched: false, spoke: false });
    if (this.ready) this.nap();
  }
  private fail(trouble: Trouble, note = '') {
    const t = this.turn;
    if ((trouble === 'limit' || trouble === 'busy') && !this.mute && t) { // jonli rejim tugadi: suhbat oddiy ovozli rejimda davom etadi
      this.unlink();
      this.spareTill = Date.now() + (trouble === 'limit' ? SPARE_LIMIT_MS : SPARE_BUSY_MS);
      t.begun = t.closed = false;
      return this.pump();
    }
    if (trouble === 'limit' || trouble === 'off' || trouble === 'busy') this.mute = true;
    if (this.mute && t?.text && !t.plain) { this.unlink(); t.plain = true; return void this.read(t); } // ovozli vaqt tugagan: savol yo'qolmaydi
    this.scrap(trouble);
    this.unlink();
    this.set({ note });
  }

  private hidden = () => {
    if (!document.hidden) return;
    const p = asking(); // telefonning ruxsat oynasi ham ilovani bir lahza orqaga o'tkazadi
    if (!p) return this.halt();
    void p.then(() => window.setTimeout(() => { if (document.hidden) this.halt(); }, 1500));
  };
  private gone = () => this.halt();
  private halt() {
    if (this.snap.phase === 'speak') this.cut();
    clearTimeout(this.nextTimer);
    this.reader?.abort();
    this.scrap(null);
    this.unlink();
    restMic();
  }
  close(): void {
    if (this.dead) return;
    this.halt();
    this.dead = true;
    clearTimeout(this.idleTimer);
    cancelAnimationFrame(this.raf);
    this.meter?.disconnect();
    document.removeEventListener('visibilitychange', this.hidden);
    window.removeEventListener('pagehide', this.gone);
  }
}
