// Mikrofon: faqat tomchi bosib turilganda (yoki «qo'lsiz» tinglashda) ochiq, qo'yib yuborilgach darhol yopiladi.
// Shu sababli AI gapirayotganda aks-sado bo'lmaydi va Android ovozni qo'ng'iroq rejimiga tushirib qo'ymaydi.
import { audioCtx } from '../engine/uisound';

export type MicError = 'denied' | 'nomic';
const FRAME = 2048;
const WANT: MediaTrackConstraints = { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true };
/** Ovoz alohida oqimda yig'iladi: ekran band bo'lsa ham gap uzilmaydi. */
const WORKLET = `registerProcessor('apex-mic',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${FRAME});this.n=0}
process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===${FRAME}){this.port.postMessage(this.b.slice(0));this.n=0}}return true}})`;
const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();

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

/** Ruxsat so'raydi va mikrofonni darhol yopadi. */
export async function askMic(): Promise<MicError | null> {
  if (!micSupported()) return 'nomic';
  try {
    (await navigator.mediaDevices.getUserMedia({ audio: WANT })).getTracks().forEach((t) => t.stop());
    return null;
  } catch (e) {
    return why(e);
  }
}

export interface Mic { stop(): void }

/** `hear` ga har ~40 ms da ovoz bo'lagi keladi. `alive` — mikrofon ochilguncha tugma qo'yib yuborilmaganmi. */
export async function openMic(hear: (x: Float32Array, rate: number) => void, alive: () => boolean): Promise<Mic | MicError | null> {
  if (!micSupported()) return 'nomic';
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: WANT }); } catch (e) { return why(e); }
  const drop = () => stream.getTracks().forEach((t) => t.stop());
  const ctx = audioCtx();
  if (!ctx || !alive()) { drop(); return ctx ? null : 'nomic'; }
  const src = ctx.createMediaStreamSource(stream), quiet = ctx.createGain();
  quiet.gain.value = 0; // tugun ishlashi uchun chiqishga ulanadi, lekin eshitilmaydi
  let node: AudioNode;
  if (await worklet(ctx)) {
    const w = new AudioWorkletNode(ctx, 'apex-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    w.port.onmessage = (e) => hear(e.data as Float32Array, ctx.sampleRate);
    node = w;
  } else {
    const p = ctx.createScriptProcessor(FRAME, 1, 1);
    p.onaudioprocess = (e) => hear(e.inputBuffer.getChannelData(0).slice(0), ctx.sampleRate);
    node = p;
  }
  src.connect(node).connect(quiet).connect(ctx.destination);
  const stop = () => { drop(); src.disconnect(); node.disconnect(); quiet.disconnect(); };
  if (!alive()) { stop(); return null; }
  return { stop };
}
