// Mikrofon: bir marta berilgan ruxsat butun ochilishga yetadi (egasi 2026-12-26: «doim so'rayapti»). Telegram har getUserMedia so'rovida ruxsat
// oynasini qaytadan chiqaradi va javobni eslab qolmaydi. Shuning uchun Telegram ichida oqim oyna yopilganda ham yopilmaydi, faqat o'chirib qo'yiladi:
// ovoz olinmaydi va hech qayerga ketmaydi. Ilova orqaga o'tsa (AWAY_MS), uzoq ishlatilmasa (KEEP_MS) yoki yopilsa — butunlay yopiladi.
// Oddiy brauzer ruxsatni o'zi eslab qoladi: u yerda oyna yopilishi bilan mikrofon ham yopiladi.
// Aks-sadoni yo'qotish so'ralmaydi: aks holda Android ovozni qo'ng'iroq rejimiga tushirib, balandligini o'zgartiradi.
import { audioCtx } from '../engine/uisound';
import { tgInitData } from '../engine/telegram';

export type MicError = 'denied' | 'nomic';
export type Hear = (x: Float32Array, rate: number) => void;
export interface Mic { stop(): void }
/** Ochiq oqim: `on(null)` — o'chirib qo'yilgan. */
interface Line { hear: Hear | null; on(f: Hear | null): void; free(): void; alive(): boolean }

const KEEP_MS = 15 * 60_000, AWAY_MS = 12_000;

const FRAME = 2048;
const WANT: MediaTrackConstraints = { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true };
/** Ovoz alohida oqimda yig'iladi: ekran band bo'lsa ham gap uzilmaydi. */
const WORKLET = `registerProcessor('apex-mic',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${FRAME});this.n=0}
process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===${FRAME}){this.port.postMessage(this.b.slice(0));this.n=0}}return true}})`;
const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();
let line: Line | null = null, dialing: Promise<Line | MicError> | null = null, epoch = 0, idle = 0, away = 0, watching = false;

/** Oqim oyna yopilganda ham saqlanadimi: ruxsatni har safar qayta so'raydigan joyda. */
export const keepsMic = (): boolean => typeof window !== 'undefined' && (!!(window as unknown as { TelegramWebviewProxy?: unknown }).TelegramWebviewProxy || !!tgInitData());

/** Ilova orqada qolsa yoki yopilsa, saqlab turilgan mikrofon ham yopiladi. */
function watch() {
  if (watching || typeof document === 'undefined' || !document.addEventListener) return;
  watching = true;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(away);
    if (document.hidden && line) away = window.setTimeout(closeMic, AWAY_MS);
  });
  window.addEventListener('pagehide', closeMic);
}

function worklet(ctx: AudioContext): Promise<boolean> {
  let p = ready.get(ctx);
  if (!p) {
    const url = ctx.audioWorklet ? URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })) : '';
    p = url ? ctx.audioWorklet.addModule(url).then(() => true, () => false).finally(() => URL.revokeObjectURL(url)) : Promise.resolve(false);
    ready.set(ctx, p);
  }
  return p;
}

export const micSupported = (): boolean => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
const why = (e: unknown): MicError => (/NotAllowed|Security|Permission/.test((e as { name?: string })?.name ?? '') ? 'denied' : 'nomic');

async function connect(): Promise<Line | MicError> {
  if (!micSupported()) return 'nomic';
  const mine = epoch;
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: WANT }); } catch (e) { return why(e); }
  const tracks = stream.getTracks(), drop = () => tracks.forEach((t) => t.stop()), ctx = audioCtx(), modern = !!ctx && (await worklet(ctx));
  if (!ctx || mine !== epoch) { drop(); return 'nomic'; } // ruxsat kelguncha oyna yopilgan
  const src = ctx.createMediaStreamSource(stream), quiet = ctx.createGain();
  quiet.gain.value = 0; // tugun ishlashi uchun chiqishga ulanadi, lekin eshitilmaydi
  let node: AudioNode;
  if (modern) {
    const w = new AudioWorkletNode(ctx, 'apex-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    w.port.onmessage = (e) => me.hear?.(e.data as Float32Array, ctx.sampleRate);
    node = w;
  } else {
    const p = ctx.createScriptProcessor(FRAME, 1, 1);
    p.onaudioprocess = (e) => me.hear?.(e.inputBuffer.getChannelData(0).slice(0), ctx.sampleRate);
    node = p;
  }
  node.connect(quiet).connect(ctx.destination);
  tracks.forEach((t) => { t.enabled = false; });
  const me: Line = {
    hear: null,
    on(f) {
      if (!f !== !me.hear) {
        tracks.forEach((t) => { t.enabled = !!f; });
        if (f) src.connect(node); else src.disconnect();
      }
      me.hear = f;
    },
    free() { me.hear = null; drop(); src.disconnect(); node.disconnect(); quiet.disconnect(); },
    alive: () => tracks.every((t) => t.readyState !== 'ended' && !t.muted),
  };
  tracks.forEach((t) => t.addEventListener('ended', () => { if (line === me) closeMic(); })); // boshqa ilova yoki qo'ng'iroq oldi
  watch();
  return (line = me);
}
function dial(): Promise<Line | MicError> {
  clearTimeout(idle);
  if (line && !line.alive()) closeMic(); // saqlab turilganda boshqa ilova olib qo'ygan
  if (line) return Promise.resolve(line);
  if (!dialing) {
    const p = connect().finally(() => { if (dialing === p) dialing = null; });
    dialing = p;
  }
  return dialing;
}

/** Ruxsat so'raydi. Oqim o'chirilgan holda ochiq qoladi: birinchi savolda ruxsat ikkinchi marta so'ralmaydi. */
export async function askMic(): Promise<MicError | null> {
  const r = await dial();
  return typeof r === 'string' ? r : null;
}
/** Mikrofon ochiq: keyingi savolda darhol tinglaydi. */
export const warm = (): boolean => !!line;
/** Ruxsat oynasi hozir ochiqmi: u ilovani bir lahza orqaga o'tkazib qo'yishi mumkin. Yopilganda bajariladi. */
export const asking = (): Promise<unknown> | null => dialing;

/** `hear` ga har ~40 ms da ovoz bo'lagi keladi. `alive` — mikrofon ochilguncha savol bekor bo'lmaganmi. */
export async function openMic(hear: Hear, alive: () => boolean): Promise<Mic | MicError | null> {
  const r = await dial();
  if (!alive()) return null;
  if (typeof r === 'string') return r;
  r.on(hear);
  return { stop: () => { if (r.hear === hear) r.on(null); } };
}

/** Ovozli oyna yopildi. Saqlab turiladigan joyda oqim jim qoladi, keyingi ochilishda ruxsat qayta so'ralmaydi. */
export function restMic(): void {
  if (!keepsMic()) return closeMic();
  line?.on(null);
  clearTimeout(idle);
  idle = window.setTimeout(closeMic, KEEP_MS);
}

export function closeMic(): void {
  clearTimeout(idle);
  clearTimeout(away);
  epoch++;
  dialing = null;
  line?.free();
  line = null;
}
