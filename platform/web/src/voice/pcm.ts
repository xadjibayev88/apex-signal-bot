// Ovoz bo'laklari: brauzer (float) ↔ Gemini Live (PCM16, base64). Mikrofon 16 kHz, javob 24 kHz.
export const IN_RATE = 16000;
export const OUT_RATE = 24000;

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64: string): Int16Array {
  const bin = atob(b64), buf = new ArrayBuffer(bin.length & ~1), u8 = new Uint8Array(buf);
  for (let i = 0; i < u8.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(buf);
}

/** Float [-1, 1] → PCM16, 16 kHz. Oyna bo'yicha o'rtacha olinadi: 48 kHz dan tushirganda shovqin bo'lmaydi. */
export function toPcm16(input: Float32Array, fromRate: number): Uint8Array {
  const ratio = fromRate / IN_RATE, out = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.min(input.length, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = a; j < b; j++) sum += input[j];
    out[i] = Math.max(-1, Math.min(1, sum / (b - a))) * 0x7fff;
  }
  return new Uint8Array(out.buffer);
}

export function rms(x: Float32Array): number {
  let sq = 0;
  for (let i = 0; i < x.length; i += 2) sq += x[i] * x[i];
  return Math.sqrt(sq / Math.max(1, x.length / 2));
}

/** Balandlik (rms) → 0…1: ko'zga va quloqqa bir xil sezilsin. */
export const loudness = (v: number): number => Math.min(1, Math.max(0, (20 * Math.log10(v + 1e-5) + 50) / 34));
