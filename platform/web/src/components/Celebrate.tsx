// To'liq ekranli maskot sahnasi (egasi 2026-12-19): dars tugaganda, yangi ligaga o'tganda, savdo yopilganda.
// Harakat usuli Duolingo sahnalaridan o'rganilgan (60fps.design), maskot va rasm — o'zimizniki.
//  win/lesson: qiya tasma bilan katta maskot zarb bilan kiradi → yorqin nur va chaqmoq → qorong'i sahna,
//              maskot tepada parvoz qiladi, sarlavha atrofida uchqunlar, kartalar ketma-ket chiqadi.
//  league:     maskot yerga siqiladi → baland sakrab ekrandan chiqadi → tushib qo'nadi, uchqunlar sochiladi.
//  welcome:    maskot uxlab yotadi → uyg'onib siqiladi → sakrab, qo'nadi (ilova qaytib ochilganda).
//  loss:       maskot karta ortidan cho'chib chiqadi, titraydi, keyin tinchlantiruvchi gap.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ZiyoMascot, type ZiyoVariant } from '../shared/ziyo/ZiyoMascot';
import './celebrate.css';

export type CelebrateKind = 'lesson' | 'league' | 'win' | 'loss' | 'welcome';
export type CelebrateStat = { label: string; value: string; color: string };

type Props = {
  kind: CelebrateKind;
  variant: ZiyoVariant;
  badge: string;
  title: string;
  sub?: string;
  stats?: CelebrateStat[];
  cta?: string;
  onClose: () => void;
};

export type CelebrateProps = Omit<Props, 'variant' | 'onClose'>;

type Phase = 'intro' | 'burst' | 'stage';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Ovozlar: Pixabay litsenziyasidagi qisqa effektlar (public/sfx/cb). Yuklanmagan bo'lsa — sintez ovoz.
let ctx: AudioContext | null = null;
let muted = false;
/** Ilova sozlamasidagi «ovoz» bilan bog'lanadi (WelcomeBack orqali). */
export function setCelebrateMuted(m: boolean) { muted = m; }
const audio = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)());
type Sfx = 'whoosh' | 'slam' | 'sparkle' | 'fanfare' | 'pop' | 'jump' | 'land' | 'oops' | 'wake' | 'chime';
const NAMES: Sfx[] = ['whoosh', 'slam', 'sparkle', 'fanfare', 'pop', 'jump', 'land', 'oops', 'wake', 'chime'];
const buf = new Map<Sfx, AudioBuffer>();
let loading: Promise<void> | null = null;
/** Ovozlarni oldindan yuklash (ilova ochilganda bir marta). */
export function preloadCelebrateSounds() {
  if (loading || typeof window === 'undefined') return loading;
  const base = `${import.meta.env.BASE_URL || '/'}sfx/cb/`;
  loading = Promise.all(NAMES.map(async (n) => {
    try {
      const r = await fetch(`${base}${n}.mp3`);
      if (!r.ok) return;
      const data = await r.arrayBuffer();
      buf.set(n, await new Promise<AudioBuffer>((ok, no) => audio().decodeAudioData(data, ok, no)));
    } catch { /* sintez ovoz ishlatiladi */ }
  })).then(() => undefined);
  return loading;
}
function play(n: Sfx, vol = 0.7, rate = 1, fallback?: () => void) {
  if (muted) return;
  try {
    const b = buf.get(n);
    if (!b) { fallback?.(); return; }
    const c = audio();
    if (c.state === 'suspended') void c.resume();
    const src = c.createBufferSource();
    const g = c.createGain();
    src.buffer = b;
    src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(g).connect(c.destination);
    src.start();
  } catch { /* ovozsiz */ }
}
function tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number) {
  if (muted) return;
  try {
    const c = audio();
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ovozsiz */ }
}
/** Boshqa sahnalar (Intro) uchun ovoz chalish. */
export function cbSound(n: Sfx, vol = 0.6, rate = 1) { void preloadCelebrateSounds(); play(n, vol, rate); }

const sound = {
  whoosh: () => play('whoosh', 0.55),
  slam: () => play('slam', 0.8, 1, () => tone(160, 0, 0.32, 0.18, 'sine', 50)),
  rise: () => play('sparkle', 0.6, 1, () => tone(300, 0, 0.5, 0.05, 'sawtooth', 1400)),
  pop: (i: number) => play('pop', 0.55, 1 + i * 0.12, () => tone(660 + i * 140, 0, 0.12, 0.06, 'triangle')),
  win: () => play('fanfare', 0.7, 1, () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, 0.07, 'triangle'))),
  chime: () => play('chime', 0.45),
  boing: () => play('jump', 0.6, 1, () => tone(220, 0, 0.35, 0.09, 'sine', 880)),
  land: () => play('land', 0.8, 0.9, () => tone(120, 0, 0.2, 0.14, 'sine', 60)),
  wake: () => play('wake', 0.6),
  snore: () => { tone(110, 0, 0.9, 0.035, 'sine', 90); tone(90, 1.1, 0.9, 0.03, 'sine', 75); },
  oops: () => play('oops', 0.6, 1, () => { tone(500, 0, 0.12, 0.06, 'square', 380); tone(380, 0.12, 0.2, 0.06, 'square', 260); }),
};

export function Celebrate({ kind, variant, badge, title, sub, stats = [], cta = 'Davom etish', onClose }: Props) {
  const quick = reduced();
  useEffect(() => { void preloadCelebrateSounds(); }, []);
  const [phase, setPhase] = useState<Phase>(quick || kind === 'loss' ? 'stage' : 'intro');
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const at = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
    if (quick) return;
    if (kind === 'loss') {
      sound.oops();
      at(1500, sound.chime);
    } else if (kind === 'welcome') {
      sound.snore();
      at(1450, sound.wake);
      at(2000, sound.boing);
      at(3280, sound.land);
      at(3360, () => setPhase('stage'));
      at(3600, sound.win);
    } else if (kind === 'league') {
      at(720, sound.boing);
      at(2000, sound.land);
      at(2080, () => setPhase('stage'));
      at(2320, sound.win);
    } else {
      sound.whoosh();
      at(260, sound.slam);
      at(1312, () => { setPhase('burst'); sound.rise(); });
      at(2640, () => setPhase('stage'));
      at(2800, sound.win);
    }
    return () => timers.current.forEach(clearTimeout);
  }, [kind, quick]);

  useEffect(() => {
    if (phase !== 'stage' || quick) return;
    const ts = stats.map((_, i) => window.setTimeout(() => sound.pop(i), 1040 + i * 260));
    return () => ts.forEach(clearTimeout);
  }, [phase, stats, quick]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const k = (e: KeyboardEvent) => e.key === 'Enter' && onClose();
    window.addEventListener('keydown', k);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', k); };
  }, [onClose]);

  const skip = () => {
    if (phase === 'stage') return;
    timers.current.forEach(clearTimeout);
    setPhase('stage');
  };

  const mood = kind === 'loss' ? 'oops' : 'happy';
  return createPortal(
    <div className={`cb cb-${kind} cb-${phase} cb-v-${variant}`} role="dialog" aria-modal="true" aria-label={title} onClick={skip}>
      {kind !== 'league' && kind !== 'welcome' && phase === 'intro' && (
        <div className="cb-band">
          <div className="cb-band-mascot"><ZiyoMascot size={230} mood="happy" variant={variant} /></div>
          <div className="cb-band-word">{badge}</div>
          {Array.from({ length: 10 }, (_, i) => <i key={i} className="cb-chip" style={{ '--i': i } as CSSProperties} />)}
        </div>
      )}
      {phase === 'burst' && (
        <div className="cb-burst">
          <div className="cb-rays" />
          <svg className="cb-bolt cb-bolt-a" viewBox="0 0 40 120" aria-hidden="true"><path d="M26 0 6 64h14L10 120l26-76H22L30 0z" /></svg>
          <svg className="cb-bolt cb-bolt-b" viewBox="0 0 40 120" aria-hidden="true"><path d="M26 0 6 64h14L10 120l26-76H22L30 0z" /></svg>
          <div className="cb-burst-mascot"><ZiyoMascot size={190} mood="happy" variant={variant} /></div>
        </div>
      )}
      {(kind === 'league' || kind === 'welcome') && phase === 'intro' && (
        <div className="cb-jump">
          {kind === 'welcome' && <span className="cb-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
          <div className="cb-jump-m"><ZiyoMascot size={170} mood={kind === 'welcome' ? 'idle' : 'happy'} variant={variant} /></div>
          <span className="cb-jump-shadow" />
        </div>
      )}
      {phase === 'stage' && (
        <div className="cb-stage" onClick={(e) => e.stopPropagation()}>
          <div className="cb-hero">
            {kind === 'loss' && <div className="cb-wall" />}
            <div className="cb-hero-m"><ZiyoMascot size={kind === 'loss' ? 150 : 168} mood={mood} variant={variant} /></div>
            {kind !== 'loss' && Array.from({ length: 8 }, (_, i) => <i key={i} className="cb-spark" style={{ '--i': i, '--x': `${Math.round(Math.cos(i * 0.785) * 130)}px`, '--y': `${Math.round(Math.sin(i * 0.785) * 110)}px` } as CSSProperties} />)}
          </div>
          <div className="cb-titlebox">
            {kind !== 'loss' && <svg className="cb-zap cb-zap-l" viewBox="0 0 30 30" aria-hidden="true"><path d="M3 15h8l-3 8 10-12h-8l3-8z" /></svg>}
            <h2 className="cb-title">{title}</h2>
            {kind !== 'loss' && <svg className="cb-zap cb-zap-r" viewBox="0 0 30 30" aria-hidden="true"><path d="M3 15h8l-3 8 10-12h-8l3-8z" /></svg>}
          </div>
          {sub && <p className="cb-sub">{sub}</p>}
          {stats.length > 0 && (
            <div className="cb-stats">
              {stats.map((s, i) => (
                <div key={s.label} className="cb-stat" style={{ '--i': i, '--c': s.color } as CSSProperties}>
                  <b>{s.label}</b>
                  <span>{s.value}</span>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="cb-cta" style={{ '--i': stats.length } as CSSProperties} onClick={onClose}>{cta}</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
