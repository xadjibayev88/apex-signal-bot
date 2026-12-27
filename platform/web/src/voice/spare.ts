// Oddiy ovozli rejim: jonli AI vaqti yoki Google limiti tugaganda savol shu yo'l bilan ketadi (server — app/spare.py).
// O'zbekcha javobni serverdagi bepul ovoz o'qiydi (token sarflanmaydi), boshqa tillarni — telefonning o'z ovozi, u bo'lmasa javob yozuv bo'lib qoladi.
import { currentLang } from '../i18n';
import { loadTurns } from '../nx/aiStore';
import { toBase64 } from './pcm';
import type { CardData } from './tools';

const API = './api/assistant/live';
const TALK_MS = 25_000, SAY_MS = 14_000;
export interface Heard { heard?: string; text?: string; cards?: CardData[]; code?: string; message?: string }

const post = (path: string, body: object, ms: number, signal: AbortSignal) => fetch(`${API}/${path}`, {
  method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : signal,
});

export function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function askAloud(pcm: readonly Uint8Array[], signal: AbortSignal): Promise<Heard> {
  const r = await post('talk', {
    audio: toBase64(join(pcm)), lang: currentLang(), tz: -new Date().getTimezoneOffset(),
    history: loadTurns().slice(-8).map((t) => ({ role: t.role === 'user' ? 'user' : 'model', text: t.text.slice(0, 500) })),
  }, TALK_MS, signal);
  const b = (await r.json().catch(() => ({}))) as Heard;
  return r.ok ? b : { code: b.code ?? 'net', message: b.message };
}

/** Bitta gapning ovozi (24 kHz PCM16) yoki null. */
export async function sayUz(text: string, signal: AbortSignal): Promise<Int16Array | null> {
  try {
    const r = await post('say', { text }, SAY_MS, signal);
    if (!r.ok) return null;
    const b = await r.arrayBuffer();
    return b.byteLength > 1000 ? new Int16Array(b.slice(44, b.byteLength - ((b.byteLength - 44) % 2))) : null;
  } catch { return null; }
}

/** Javob o'zbekchami: ovoz modeli faqat o'zbekcha o'qiydi. */
export function isUzbek(text: string): boolean {
  if (/[а-яё]/i.test(text)) return false;
  const t = ` ${text.toLowerCase().replace(/[ʻʼ‘’`]/g, "'")} `;
  return (t.match(/[og]'|\b(va|bu|uchun|bilan|hozir|emas|narxi?|kerak|lekin|ham|qanday|edi|bo'l\w*|\w+(ning|dagi|lar|gan|yapti|moqda))\b/g) ?? []).length >= 2;
}

/** Gaplarga bo'ladi: birinchisi tayyor bo'lishi bilan aytiladi. Juda qisqasi keyingisiga qo'shiladi. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const p of text.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…](?=\S)[^.!?…]*)*/g) ?? [text]) {
    const s = p.trim(), last = out[out.length - 1];
    if (!s) continue;
    if (last && (last.length < 24 || s.length < 12)) out[out.length - 1] = `${last} ${s}`; else out.push(s);
  }
  return out.flatMap((s) => (s.length <= 280 ? [s] : s.match(/.{1,270}(?:\s|$)/g) ?? [s])).map((s) => s.trim());
}

/** Telefonning o'z ovozi (o'zbekchadan boshqa tillar). Shu tilda ovoz bo'lmasa — false. */
export function sayPhone(text: string): boolean {
  const syn = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  const lang = /[а-яё]/i.test(text) ? 'ru' : currentLang();
  const voice = syn?.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
  if (!syn || !voice) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  syn.cancel();
  syn.speak(u);
  return true;
}
export const hushPhone = (): void => { if (typeof window !== 'undefined') window.speechSynthesis?.cancel(); };
