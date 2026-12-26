// Ovozli suhbat dvigateli (Gemini Live): mikrofon → AI → ovoz va kartalar.
//  · Tomchi bosib turilganda yoziladi, qo'yib yuborilganda javob keladi; tez bosib qo'yib yuborilsa — «qo'lsiz»: jim bo'lganda o'zi yuboradi.
//  · Ulanish kechiksa gap yo'qolmaydi: ovoz yig'ib boriladi va aloqa ochilgan zahoti ketadi. Uzilsa javobsiz savol bir marta o'zi qaytariladi.
//  · AI gapirayotganda bosilsa — darhol jim bo'ladi. 25 soniya jimlikdan keyin aloqa yopiladi: vaqt bekorga sarflanmaydi.
// Ekran — VoiceScene.tsx, server tomoni — app/voice.py.
import { currentLang, tr } from '../i18n';
import { audioCtx } from '../engine/uisound';
import { loadTurns, saveTurns } from '../nx/aiStore';
import { fromBase64, loudness, OUT_RATE, rms, toBase64, toPcm16 } from './pcm';
import { clean, Pace, words } from './pace';
import { openMic, type Mic } from './mic';
import { KIND, runTool, symOf, type CardData, type Kind, type Page } from './tools';

export type Phase = 'idle' | 'listen' | 'think' | 'speak';
export type Trouble = 'denied' | 'nomic' | 'limit' | 'net' | 'off' | 'quiet';
/** `about` — qaysi tanga haqida (karta to'lguncha ham ko'rinadi). */
export interface Card { id: number; turn: number; kind: Kind; state: 'work' | 'done' | 'fail'; data?: CardData; folded: boolean; about: string }
export interface Snap {
  phase: Phase;
  /** Foydalanuvchi gapi va AI javobi; `said` — javobning nechta belgisi aytilgan. */
  you: string; ai: string; said: number;
  cards: Card[]; trouble: Trouble | null; note: string; latched: boolean; turn: number;
  /** Mikrofon yozyapti: shundan keyin gapirsa bo'ladi. */
  hot: boolean;
}

interface Turn {
  id: number; at: number; pcm: Uint8Array[]; sent: number; begun: boolean; ended: boolean; closed: boolean;
  /** Yozma savol (tayyor savollar): ovoz o'rniga matn ketadi. */
  text: string; spoke: boolean; quiet: number; ms: number; retried: boolean; pace: Pace; tools: number; heard: boolean; wall: number; done: boolean; page: Page | null;
}
type Token = { token?: string; url?: string; setup?: unknown; session?: string; seconds?: number; code?: string; message?: string };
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
const LINK_MS = 12_000, REPLY_MS = 11_000, IDLE_MS = 25_000;
/** Barmoq qo'yib yuborilgach ham oxirgi bo'g'in kesilmasin. */
const TAIL_MS = 170;
const MAX_TURN_MS = 45_000;
/** «Qo'lsiz» rejim: gapdan keyin shuncha jimlik — savol tugadi; umuman gapirilmasa — bekor. */
const QUIET_MS = 1150, SILENT_MS = 7000;
/** Karta «ishlayapti» holatida kamida shuncha turadi: ko'z ilg'asin. */
const WORK_MS = 520;
const KEEP_FOLDED = 2;

export class Talk {
  snap: Snap = { phase: 'idle', you: '', ai: '', said: 0, cards: [], trouble: null, note: '', latched: false, turn: 0, hot: false };
  /** Ovoz balandligi 0…1 (o'zingizniki yoki AI'niki): yorug'lik va tomchi shunga qarab harakat qiladi. */
  level = 0;
  onGo?: (p: Page) => void;
  private subs = new Set<() => void>();
  private ws: WebSocket | null = null;
  private ready = false;
  private linking = false;
  private epoch = 0;
  private session = '';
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
  private raf = 0;
  private dead = false;
  private linkTimer = 0;
  private replyTimer = 0;
  private idleTimer = 0;

  sub = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
  get = () => this.snap;
  private set(p: Partial<Snap>) { this.snap = { ...this.snap, ...p }; this.subs.forEach((f) => f()); }

  constructor() {
    document.addEventListener('visibilitychange', this.hidden);
    window.addEventListener('pagehide', this.gone);
    this.raf = requestAnimationFrame(this.tick);
  }

  // ---------- Gapirish ----------
  start(latched = false, text = ''): void {
    if (this.dead || this.snap.phase === 'listen') return;
    audioCtx();
    this.cut();
    const t: Turn = { id: this.snap.turn + 1, at: performance.now(), pcm: [], sent: 0, begun: false, ended: !!text, closed: false, text, spoke: false, quiet: 0, ms: 0, retried: false, pace: new Pace(), tools: 0, heard: false, wall: 0, done: false, page: null };
    this.turn = t;
    this.seen = 0;
    clearTimeout(this.idleTimer);
    const cards = this.snap.cards.filter((c) => c.state === 'done').slice(-KEEP_FOLDED).map((c) => ({ ...c, folded: true }));
    this.set({ phase: text ? 'think' : 'listen', you: text, ai: '', said: 0, trouble: null, note: '', latched, turn: t.id, hot: false, cards });
    if (!text) void openMic((x, rate) => this.hear(t, x, rate), () => this.turn === t && !t.ended && !this.dead).then((m) => {
      if (typeof m === 'string') { if (this.turn === t) this.fail(m); } else if (m) this.mic = m;
    });
    if (this.leaving) this.unlink();
    if (this.ready) this.pump(); else if (!this.linking) void this.link();
  }

  /** Muammoni ekranda aytadi (ruxsat berilmadi va hokazo). */
  warn(trouble: Trouble | null): void { this.set({ trouble, note: '' }); }

  /** Tayyor savolni yuboradi: javob ovoz bilan keladi. */
  ask(text: string): void { if (this.snap.phase !== 'listen') this.start(false, text); }

  /** Tez bosib qo'yib yuborildi: tinglash davom etadi, jim bo'lganda o'zi yuboradi. */
  latch(): void { if (this.snap.phase === 'listen') this.set({ latched: true }); }

  stop(): void {
    const t = this.turn;
    if (!t || this.snap.phase !== 'listen') return;
    audioCtx(); // barmoq ko'tarildi — brauzer endi ovoz chalishga aniq ruxsat beradi
    if (t.ms < 250) return this.latch(); // mikrofon kech ochildi: savol yo'qolmasin, tinglashda davom etadi
    if (!t.spoke && t.ms < 1500) return this.scrap('quiet');
    this.set({ phase: 'think', latched: false });
    window.setTimeout(() => { t.ended = true; if (this.turn === t) { this.hush(); this.pump(); } }, TAIL_MS);
  }

  private hear(t: Turn, x: Float32Array, rate: number) {
    if (t.ended || this.turn !== t) return;
    const v = rms(x), ms = (x.length / rate) * 1000;
    this.floor = v < this.floor ? this.floor * 0.7 + v * 0.3 : this.floor + (v - this.floor) * 0.004;
    const loud = v > Math.max(0.011, this.floor * 2.8);
    this.micLevel = loudness(v);
    t.ms += ms;
    if (!this.snap.hot) this.set({ hot: true });
    t.quiet = loud ? 0 : t.quiet + ms;
    if (loud) t.spoke = true;
    t.pcm.push(toPcm16(x, rate));
    this.pump();
    if (this.snap.phase !== 'listen') return;
    if (t.ms > MAX_TURN_MS || (this.snap.latched && t.spoke && t.quiet > QUIET_MS)) this.stop();
    else if (this.snap.latched && !t.spoke && t.ms > SILENT_MS) this.scrap('quiet');
  }

  /** Mikrofonni yopadi. */
  private hush() { this.mic?.stop(); this.mic = null; this.micLevel = 0; }

  /** Navbatdagi ovozni yuboradi. Qayta ulanganda `sent` nolga tushadi — savol boshidan ketadi. */
  private pump() {
    const t = this.turn;
    if (!t || !this.ready || t.closed) return;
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
        body: JSON.stringify({ lang: currentLang(), history: loadTurns().slice(-8).map((t) => ({ role: t.role, text: t.text.slice(0, 500) })) }),
      });
      tok = (await r.json().catch(() => ({}))) as Token;
      if (!mine()) { if (tok.session) this.release(tok.session); return; }
      if (!r.ok || !tok.token || !tok.url?.startsWith(HOST)) return this.fail(tok.code === 'limit' || tok.code === 'rate' ? 'limit' : tok.code === 'no_key' ? 'off' : 'net', tok.message);
    } catch {
      if (mine()) this.fail('net');
      return;
    }
    this.session = tok.session ?? '';
    const ws = new WebSocket(`${tok.url}?access_token=${encodeURIComponent(tok.token)}`), utf = new TextDecoder();
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ setup: tok.setup }));
    ws.onmessage = (e) => {
      if (!mine()) return;
      try { this.receive(JSON.parse(typeof e.data === 'string' ? e.data : utf.decode(e.data as ArrayBuffer)) as Msg); } catch { /* tushunarsiz xabar */ }
    };
    ws.onclose = () => { if (mine()) this.lost(); };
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

  /** Aloqa uzildi: javobsiz savol bir marta o'zi qaytariladi. */
  private lost() {
    this.unlink();
    const t = this.turn, { phase } = this.snap;
    if (!t || phase === 'idle') return;
    if (phase === 'speak') { t.pace.end(); t.done = true; return; } // kelgan joyigacha aytib tugatadi
    if (phase === 'think' ? t.retried : this.breaks++ > 1) return this.fail('net');
    if (phase === 'think') t.retried = true;
    t.begun = t.closed = false;
    t.sent = 0;
    void this.link();
  }

  private awaitReply(on: boolean) {
    clearTimeout(this.replyTimer);
    if (on) this.replyTimer = window.setTimeout(() => this.lost(), REPLY_MS);
  }

  private receive(m: Msg) {
    if (m.setupComplete) { clearTimeout(this.linkTimer); this.ready = true; this.linking = false; this.pump(); return; }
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
    else if (!t.tools) this.scrap('quiet'); // AI hech narsa eshitmadi
  }

  // ---------- Vositalar ----------
  private async tool(f: Call) {
    const t = this.turn, epoch = this.epoch, kind = KIND[f.name], id = ++this.cardNo, from = performance.now();
    if (!t) return;
    t.tools++;
    this.awaitReply(false);
    if (kind) this.set({ cards: [...this.snap.cards.map((c, i, all) => (c.turn === t.id && i < all.length - 1 ? { ...c, folded: true } : c)), { id, turn: t.id, kind, state: 'work' as const, folded: false, about: symOf(f.args?.coin) }].slice(-4) });
    const r = await runTool(f.name, f.args ?? {});
    if (epoch !== this.epoch || this.turn !== t) return;
    this.send({ toolResponse: { functionResponses: [{ id: f.id, name: f.name, response: r.say }] } });
    if (!t.heard) this.awaitReply(true);
    if (r.data?.kind === 'page') t.page = r.data.page;
    window.setTimeout(() => this.set({ cards: this.snap.cards.map((c) => (c.id === id ? { ...c, state: r.data ? 'done' : 'fail', data: r.data } : c)) }), Math.max(0, WORK_MS - (performance.now() - from)));
  }

  // ---------- AI ovozi ----------
  private play(t: Turn, pcm: Int16Array) {
    const ctx = audioCtx();
    if (!pcm.length) return;
    this.awaitReply(false);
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
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => this.unlink(), this.leaving ? 0 : IDLE_MS);
    if (t?.page) this.onGo?.(t.page);
  }

  /** Yangi savol boshlandi: AI jim bo'ladi, aytib ulgurgani suhbatda qoladi. */
  private cut() {
    const t = this.turn;
    if (t?.closed && !t.done) this.stale = true;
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
    this.set({ phase: 'idle', trouble, latched: false });
  }
  private fail(trouble: Trouble, note = '') {
    this.scrap(trouble);
    this.unlink();
    this.set({ note });
  }

  private hidden = () => { if (document.hidden) this.halt(); };
  private gone = () => this.halt();
  private halt() {
    if (this.snap.phase === 'speak') this.cut();
    this.scrap(null);
    this.unlink();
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
