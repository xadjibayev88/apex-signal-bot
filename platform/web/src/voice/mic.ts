// Mikrofon: ovozli oyna ochiq turganda bitta oqim hamma savolga yetadi. Telegram har getUserMedia so'rovida ruxsat oynasini qaytadan chiqaradi,
// shuning uchun oqim savollar orasida yopilmaydi, faqat o'chirib qo'yiladi: ovoz yozilmaydi va hech qayerga ketmaydi. Oyna yopilsa yoki ilova orqaga
// o'tsa — butunlay yopiladi (closeMic). Aks-sadoni yo'qotish so'ralmaydi: aks holda Android ovozni qo'ng'iroq rejimiga tushirib, balandligini o'zgartiradi.
import { audioCtx } from '../engine/uisound';

export type MicError = 'denied' | 'nomic';
export type Hear = (x: Float32Array, rate: number) => void;
export interface Mic { stop(): void }
/** Ochiq oqim: `on(null)` — o'chirib qo'yilgan. */
interface Line { hear: Hear | null; on(f: Hear | null): void; free(): void }

const FRAME = 2048;
const WANT: MediaTrackConstraints = { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true };
/** Ovoz alohida oqimda yig'iladi: ekran band bo'lsa ham gap uzilmaydi. */
const WORKLET = `registerProcessor('apex-mic',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${FRAME});this.n=0}
process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===${FRAME}){this.port.postMessage(this.b.slice(0));this.n=0}}return true}})`;
const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();
let line: Line | null = null, dialing: Promise<Line | MicError> | null = null, epoch = 0;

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
  };
  tracks.forEach((t) => t.addEventListener('ended', () => { if (line === me) closeMic(); })); // boshqa ilova yoki qo'ng'iroq oldi
  return (line = me);
}
function dial(): Promise<Line | MicError> {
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

export function closeMic(): void {
  epoch++;
  dialing = null;
  line?.free();
  line = null;
}
