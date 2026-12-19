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
import { Pal, type PalKind } from './pal/Pal';
import type { PalMood } from './pal/pal-store';
import './celebrate.css';

// Sahnadagi maskot: egasining maskoti bo'lsa (mushukcha, tomchi, uchuvchi, beretli) — har bosqichda
// o'z hissiyoti bilan (yulduz ko'z, qah-qah, faxr, jahl-qat'iyat, uyqu, cho'chish...).
const PAL_OF: Partial<Record<string, PalKind>> = { gotopic: 'cat', apex: 'blob', safar: 'pilot', voila: 'beret' };
export function SceneMascot({ variant, size, face, fallback = 'happy' }: { variant: ZiyoVariant; size: number; face: PalMood; fallback?: 'idle' | 'happy' | 'oops' }) {
  const k = PAL_OF[variant as string];
  if (k) return <Pal kind={k} size={size} mood={face} />;
  return <ZiyoMascot size={size} mood={fallback} variant={variant} />;
}
const START: Record<string, PalMood> = { lesson: 'star', win: 'star', league: 'angry', welcome: 'sleep', loss: 'shock' };
const STAGE_FACES: Record<string, PalMood[]> = {
  loss: ['nervous', 'shy', 'think'],
  welcome: ['love', 'laugh', 'wink', 'cheer'],
  league: ['star', 'cheer', 'proud', 'laugh'],
  lesson: ['proud', 'cheer', 'love', 'laugh', 'wink'],
  win: ['proud', 'cool', 'cheer', 'laugh'],
};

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
// Maskotning «ovozi» (Duolingo qahramonlaridek ma'nosiz, yoqimli tovushlar): har hissiyotga o'z ohangi.
// [boshlang'ich chastota, oxirgi chastota, davomiyligi, keyingi bo'g'ingacha oraliq]
type Syl = [number, number, number, number];
const VOICE: Partial<Record<PalMood, Syl[]>> = {
  laugh: [[880, 1100, 0.07, 0.09], [820, 1040, 0.07, 0.09], [760, 980, 0.07, 0.09], [700, 900, 0.09, 0.1]],
  cheer: [[520, 780, 0.1, 0.1], [700, 1240, 0.22, 0]],
  star: [[1320, 1760, 0.08, 0.07], [1568, 2093, 0.08, 0.07], [1760, 2349, 0.14, 0]],
  love: [[660, 880, 0.18, 0.16], [880, 700, 0.26, 0]],
  proud: [[392, 392, 0.1, 0.11], [523, 523, 0.1, 0.11], [659, 784, 0.24, 0]],
  wink: [[900, 1400, 0.06, 0.05], [1400, 1200, 0.05, 0]],
  cool: [[300, 180, 0.22, 0.04], [420, 520, 0.12, 0]],
  shock: [[500, 1300, 0.16, 0]],
  nervous: [[520, 470, 0.08, 0.08], [500, 450, 0.08, 0.08], [480, 420, 0.12, 0]],
  shy: [[740, 820, 0.07, 0.12], [700, 760, 0.07, 0]],
  sad: [[520, 330, 0.36, 0]],
  think: [[260, 300, 0.18, 0.12], [300, 260, 0.22, 0]],
  angry: [[180, 140, 0.12, 0.05], [200, 150, 0.14, 0]],
  sleep: [[120, 95, 0.7, 0]],
  silly: [[600, 1200, 0.08, 0.04], [1200, 500, 0.1, 0]],
  curious: [[400, 760, 0.16, 0]],
  happy: [[620, 860, 0.1, 0.08], [860, 1000, 0.12, 0]],
};
/** Maskot hissiyoti almashganda qisqa «gap». */
export function faceVoice(face: PalMood) {
  if (muted) return;
  const v = VOICE[face];
  if (!v) return;
  let t = 0;
  for (const [f, to, d, gap] of v) {
    const type: OscillatorType = face === 'angry' || face === 'cool' ? 'triangle' : 'sine';
    tone(f, t, d, face === 'sleep' ? 0.035 : 0.07, type, to);
    tone(f * 2, t, d * 0.8, 0.012, 'sine', to * 2); // yengil «yorqinlik»
    t += d + gap;
  }
  if (face === 'star') play('sparkle', 0.35, 1.3);
  if (face === 'cheer') play('pop', 0.4, 1.4);
}
// Telegram/brauzer ovozni faqat birinchi bosishdan keyin ruxsat beradi: birinchi tegishda ovozni yoqamiz.
if (typeof window !== 'undefined') {
  const unlock = () => { try { const c = audio(); if (c.state === 'suspended') void c.resume(); } catch { /* */ } };
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('touchstart', unlock, { once: true, passive: true });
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
  const [face, setFace] = useState<PalMood>(START[kind] ?? 'happy');
  const firstFace = useRef(true);
  useEffect(() => {
    if (firstFace.current) { firstFace.current = false; if (kind === 'welcome' || kind === 'loss') return; }
    if (!quick) faceVoice(face);
  }, [face, kind, quick]);

  useEffect(() => {
    const at = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
    if (quick) return;
    if (kind === 'loss') {
      sound.oops();
      at(1500, () => { sound.chime(); setFace('nervous'); });
    } else if (kind === 'welcome') {
      sound.snore();
      at(1450, () => { sound.wake(); setFace('shock'); });
      at(2000, () => { sound.boing(); setFace('laugh'); });
      at(3280, () => { sound.land(); setFace('cheer'); });
      at(3360, () => setPhase('stage'));
      at(3600, sound.win);
    } else if (kind === 'league') {
      at(720, () => { sound.boing(); setFace('cheer'); });
      at(2000, sound.land);
      at(2080, () => setPhase('stage'));
      at(2320, sound.win);
    } else {
      sound.whoosh();
      at(260, sound.slam);
      at(1312, () => { setPhase('burst'); setFace('laugh'); sound.rise(); });
      at(2640, () => setPhase('stage'));
      at(2800, sound.win);
    }
    return () => timers.current.forEach(clearTimeout);
  }, [kind, quick]);

  useEffect(() => {
    if (phase !== 'stage') return;
    const list = STAGE_FACES[kind] ?? STAGE_FACES.lesson;
    let i = 0;
    setFace(list[0]);
    if (quick) return;
    const id = window.setInterval(() => { i = (i + 1) % list.length; setFace(list[i]); }, 2300);
    return () => clearInterval(id);
  }, [phase, kind, quick]);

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
          <div className="cb-band-mascot"><SceneMascot size={230} face={face} variant={variant} /></div>
          <div className="cb-band-word">{badge}</div>
          {Array.from({ length: 10 }, (_, i) => <i key={i} className="cb-chip" style={{ '--i': i } as CSSProperties} />)}
        </div>
      )}
      {phase === 'burst' && (
        <div className="cb-burst">
          <div className="cb-rays" />
          <svg className="cb-bolt cb-bolt-a" viewBox="0 0 40 120" aria-hidden="true"><path d="M26 0 6 64h14L10 120l26-76H22L30 0z" /></svg>
          <svg className="cb-bolt cb-bolt-b" viewBox="0 0 40 120" aria-hidden="true"><path d="M26 0 6 64h14L10 120l26-76H22L30 0z" /></svg>
          <div className="cb-burst-mascot"><SceneMascot size={190} face={face} variant={variant} /></div>
        </div>
      )}
      {(kind === 'league' || kind === 'welcome') && phase === 'intro' && (
        <div className="cb-jump">
          {kind === 'welcome' && <span className="cb-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
          <div className="cb-jump-m"><SceneMascot size={170} face={face} fallback={kind === 'welcome' ? 'idle' : 'happy'} variant={variant} /></div>
          <span className="cb-jump-shadow" />
        </div>
      )}
      {phase === 'stage' && (
        <div className="cb-stage" onClick={(e) => e.stopPropagation()}>
          <div className="cb-hero">
            {kind === 'loss' && <div className="cb-wall" />}
            <div className="cb-hero-m"><SceneMascot size={kind === 'loss' ? 150 : 168} face={face} fallback={mood} variant={variant} /></div>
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
