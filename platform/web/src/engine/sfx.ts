// Kirish ekranlari uchun yengil ovozlar (videodagidek): tugma chiqillashi, katakka bo'linish shivirlashi,
// «Tasdiqlandi» jarangi va xato g'o'ng'irlashi. Fayl yuklanmaydi — hammasi WebAudio'da sintez qilinadi.
let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(start: number, dur: number, vol: number, f0: number, f1: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(c.destination);
  s.start(t);
}

export const sfx = {
  /** Klaviatura chiqillashi. */
  tick() {
    noise(0, 0.035, 0.12, 3200, 1800);
    tone(1900, 0, 0.03, 0.03, 'triangle');
  },
  /** Maydon kataklarga bo'linganda yengil «shuv». */
  split() {
    noise(0, 0.28, 0.07, 600, 4200);
  },
  /** Tekshirilmoqda — past «tup». */
  verify() {
    tone(420, 0, 0.12, 0.05, 'sine', 300);
  },
  /** Tasdiqlandi — ikki notali jarang. */
  success() {
    tone(1046, 0, 0.22, 0.07);
    tone(1568, 0.09, 0.38, 0.07);
    tone(2093, 0.18, 0.5, 0.035);
  },
  /** Ilova ochilishi — yumshoq ko'tariluvchi shivir. */
  open() {
    noise(0, 0.5, 0.05, 300, 2600);
  },
  error() {
    tone(180, 0, 0.16, 0.08, 'square', 140);
    tone(150, 0.12, 0.2, 0.06, 'square', 110);
  },
};
