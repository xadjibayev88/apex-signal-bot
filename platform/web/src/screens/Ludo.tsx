// Ludo — 4 kishilik jonli o'yin (egasi buyrug'i, 2026-12-06). Qoidalar: src/shared/ludo.ts, xona va zar: server.
// Taxta SVG'da chiziladi va har o'yinchiga o'z rangi pastki chap burchakda ko'rinadigan qilib buriladi.
// Toshlar katakma-katak sakrab yuradi, urilgan tosh uyiga uchadi; tovushlar WebAudio'da sintez qilinadi.
// Bu fayl uchala ilovada bir xil: farqi faqat props (API manzili, ranglar, fon).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { BASE, FINISH, LAST_TRACK, legalMoves, SAFE_CELLS, type LudoEvent, type LudoState } from '../shared/ludo';
import './ludo.css';

type SeatView = { name: string; av: string; bot: boolean; auto: boolean; online: boolean; left: boolean } | null;
interface Snap {
  code: string;
  open: boolean;
  phase: 'lobby' | 'play' | 'done';
  host: number;
  you: number;
  seq: number;
  seats: SeatView[];
  game: LudoState | null;
  ev: LudoEvent | null;
  left: number;
  turnMs: number;
  startIn: number;
  react: { seat: number; e: string; n: number } | null;
}
interface Session { pid: string; token: string; code: string }

export interface LudoProps {
  onExit: () => void;
  api?: string;
  name?: string;
  av?: string;
  colors?: [string, string, string, string];
  bg?: string;
  sound?: boolean;
  appName?: string;
}

const REACTIONS = ['👍', '😂', '😮', '😡', '🔥', '👋'];
const AVATARS = ['🦁', '🐼', '🦊', '🐯', '🐸', '🐵', '🦄', '🐙'];
const SESSION_KEY = 'ludo.session.v1';
const STEP_MS = 150;

// ── Taxta geometriyasi (15×15 katak). Yo'l soat yo'nalishida, 0-o'rindiqning start katagidan boshlanadi.
const PATH: [number, number][] = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0],
  [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7],
  [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14],
  [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7], [0, 6],
];
const HOME: [number, number][][] = [
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
];
const QUAD: [number, number][] = [[0, 0], [9, 0], [9, 9], [0, 9]];
const GOAL: [number, number][] = [[6.75, 7.5], [7.5, 6.75], [8.25, 7.5], [7.5, 8.25]];
const TRI = ['6,6 7.5,7.5 6,9', '6,6 9,6 7.5,7.5', '9,6 9,9 7.5,7.5', '6,9 9,9 7.5,7.5'];

function basePos(seat: number, tok: number): [number, number] {
  const [qx, qy] = QUAD[seat];
  return [qx + (tok % 2 ? 4.2 : 1.8), qy + (tok < 2 ? 1.8 : 4.2)];
}
function tokenPos(seat: number, p: number, tok: number): [number, number] {
  if (p === BASE) return basePos(seat, tok);
  if (p >= FINISH) {
    const [gx, gy] = GOAL[seat];
    const o = [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]][tok];
    return [gx + o[0] * 0.8, gy + o[1] * 0.8];
  }
  const [c, r] = p > LAST_TRACK ? HOME[seat][p - LAST_TRACK - 1] : PATH[(p + seat * 13) % 52];
  return [c + 0.5, r + 0.5];
}

// ── Tovushlar: kichik sintezator (fayl yuklanmaydi).
let ctx: AudioContext | null = null;
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, slide = 0, delay = 0) {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch {
    /* ovoz yo'q */
  }
}
const SFX = {
  dice: () => { for (let i = 0; i < 6; i++) tone(180 + Math.random() * 260, 0.05, 'square', 0.05, 0, i * 0.07); },
  step: (i: number) => tone(520 + i * 40, 0.07, 'triangle', 0.08),
  capture: () => { tone(660, 0.18, 'sawtooth', 0.08, -420); tone(220, 0.3, 'square', 0.05, -120, 0.12); },
  home: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.1, 0, i * 0.08)),
  turn: () => { tone(880, 0.09, 'sine', 0.1); tone(1320, 0.12, 'sine', 0.08, 0, 0.09); },
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.11, 0, i * 0.11)),
  tap: () => tone(420, 0.05, 'sine', 0.06),
};
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* yo'q */ } };

function readSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') as Session | null;
    return s && typeof s.pid === 'string' ? s : null;
  } catch {
    return null;
  }
}
function saveSession(s: Session | null) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* saqlash bloklangan */
  }
}

export function Ludo({ onExit, api = '/api/ludo', name = '', av, colors = ['#7B5CF0', '#E0479E', '#E0A100', '#14B8A6'], bg = '#0B0D24', sound = true, appName = '' }: LudoProps) {
  const [session, setSession] = useState<Session | null>(readSession);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const myAv = useMemo(() => av || AVATARS[Math.floor(Math.random() * AVATARS.length)], [av]);
  const sfx = useCallback(<K extends keyof typeof SFX>(k: K, ...a: Parameters<(typeof SFX)[K]>) => {
    if (sound) (SFX[k] as (...x: unknown[]) => void)(...a);
  }, [sound]);

  const post = useCallback(async (path: string, body: object) => {
    const res = await fetch(`${api}/${path}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.detail || 'Xatolik, qayta urinib ko‘ring');
    return data;
  }, [api]);

  const enter = async (mode: 'quick' | 'create' | 'bots' | 'join', code?: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    sfx('tap');
    try {
      const r = (await post('join', { mode, code, name, av: myAv })) as Session;
      const s = { pid: r.pid, token: r.token, code: r.code };
      saveSession(s);
      setSession(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = useCallback(async (a: string, v?: number) => {
    if (!session) return;
    try {
      const r = await post('act', { pid: session.pid, token: session.token, a, v });
      if (r.message) setError(r.message);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [post, session]);

  // Jonli oqim.
  useEffect(() => {
    if (!session) return;
    const es = new EventSource(`${api}/events?pid=${encodeURIComponent(session.pid)}&token=${encodeURIComponent(session.token)}`);
    let got = false;
    es.onmessage = (m) => {
      got = true;
      try {
        setSnap(JSON.parse(m.data) as Snap);
      } catch {
        /* buzuq xabar */
      }
    };
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED || !got) {
        // Xona yo'q (server qayta ishga tushdi yoki o'yin tozalandi).
        if (!got) {
          es.close();
          saveSession(null);
          setSession(null);
          setSnap(null);
        }
      }
    };
    return () => es.close();
  }, [api, session]);

  const leave = async () => {
    if (snap?.phase === 'play' && !window.confirm("O'yindan chiqasizmi? O'rningizga bot o'ynaydi.")) return;
    if (session) void act('leave');
    saveSession(null);
    setSession(null);
    setSnap(null);
  };

  const exit = async () => {
    if (session) await leave();
    if (!readSession()) onExit();
  };

  const style = { '--ld-bg': bg, '--c0': colors[0], '--c1': colors[1], '--c2': colors[2], '--c3': colors[3] } as CSSProperties;
  let body;
  if (!session || !snap) body = <Menu busy={busy || !!session} error={error} onEnter={enter} appName={appName} />;
  else if (snap.phase === 'lobby') body = <Lobby snap={snap} colors={colors} act={act} error={error} />;
  else body = <Game snap={snap} colors={colors} act={act} sfx={sfx} onAgain={() => void act('rematch')} onLeave={() => void leave()} />;

  return createPortal(
    <div className="ld" style={style} role="dialog" aria-modal="true" aria-label="Ludo">
      <div className="ld-glow g1" aria-hidden="true" />
      <div className="ld-glow g2" aria-hidden="true" />
      <header className="ld-top">
        <button type="button" className="ld-icon" onClick={() => void exit()} aria-label="Orqaga">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <b className="ld-brand">LUDO</b>
        {snap && snap.phase !== 'lobby' ? <span className="ld-code">#{snap.code}</span> : <span className="ld-code" />}
      </header>
      {body}
    </div>,
    document.body,
  );
}

// ── Menyu
function Menu({ busy, error, onEnter, appName }: { busy: boolean; error: string; onEnter: (m: 'quick' | 'create' | 'bots' | 'join', code?: string) => void; appName: string }) {
  const [code, setCode] = useState('');
  return (
    <div className="ld-menu">
      <div className="ld-hero" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="ld-hero-pawn" style={{ '--i': i, background: `var(--c${i})` } as CSSProperties} />
        ))}
        <HeroDie />
      </div>
      <h1 className="ld-title">Ludo</h1>
      <p className="ld-lead">4 kishigacha jonli o'yin. Do'stlaringizni chaqiring yoki tezkor o'yinda raqib toping{appName ? ` — ${appName} ichida` : ''}.</p>
      <button type="button" className="ld-btn ld-primary" disabled={busy} onClick={() => onEnter('quick')}>
        <span>⚡</span> Tezkor o'yin
        <small>Onlayn raqiblar, 20 soniyada topilmasa — botlar</small>
      </button>
      <button type="button" className="ld-btn" disabled={busy} onClick={() => onEnter('create')}>
        <span>👥</span> Do'stlar bilan
        <small>Xona ochib, kodini 3 do'stingizga yuboring</small>
      </button>
      <form
        className="ld-join"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) onEnter('join', code);
        }}
      >
        <input inputMode="numeric" pattern="\d*" maxLength={4} placeholder="Xona kodi" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-label="Xona kodi" />
        <button type="submit" className="ld-btn ld-small" disabled={busy || code.length !== 4}>Kirish</button>
      </form>
      <button type="button" className="ld-btn ld-ghost" disabled={busy} onClick={() => onEnter('bots')}>
        <span>🤖</span> Botlar bilan mashq
      </button>
      {error && <p className="ld-err" role="alert">{error}</p>}
      <details className="ld-rules">
        <summary>Qoidalar</summary>
        <ul>
          <li>Toshni uydan chiqarish uchun <b>6</b> tushishi kerak.</li>
          <li>6 tushsa, raqibni ursangiz yoki tosh markazga yetsa — yana bir yurish.</li>
          <li>Ketma-ket uchta 6 — navbat kuyadi.</li>
          <li>Raqib toshi ustiga tushsangiz, u uyiga qaytadi. ★ va start kataklarida urib bo'lmaydi.</li>
          <li>Markazga aniq son bilan kiriladi. 4 toshini birinchi olib kirgan g'olib.</li>
          <li>Har yurishga 15 soniya. Ulanish uzilsa, o'rningizga bot o'ynab turadi.</li>
        </ul>
      </details>
    </div>
  );
}

function HeroDie() {
  const [v, setV] = useState(6);
  useEffect(() => {
    const t = window.setInterval(() => setV(1 + Math.floor(Math.random() * 6)), 1400);
    return () => clearInterval(t);
  }, []);
  return <span className="ld-hero-die"><Die value={v} rolling={false} /></span>;
}

// ── Kutish xonasi
function Lobby({ snap, colors, act, error }: { snap: Snap; colors: string[]; act: (a: string, v?: number) => void; error: string }) {
  const isHost = snap.host === snap.you;
  const [startIn, setStartIn] = useState(snap.startIn);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const until = Date.now() + snap.startIn;
    setStartIn(snap.startIn);
    if (!snap.startIn) return;
    const t = window.setInterval(() => setStartIn(Math.max(0, until - Date.now())), 250);
    return () => clearInterval(t);
  }, [snap.startIn, snap.seq]);
  const count = snap.seats.filter(Boolean).length;
  const share = async () => {
    const text = `Ludo o'ynaymiz! Xona kodi: ${snap.code}`;
    try {
      if (navigator.share) await navigator.share({ text, url: location.origin });
      else {
        await navigator.clipboard.writeText(`${text}\n${location.origin}`);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      /* bekor qilindi */
    }
  };
  return (
    <div className="ld-lobby">
      {snap.open ? (
        <div className="ld-search">
          <span className="ld-radar" aria-hidden="true" />
          <b>Raqiblar qidirilmoqda…</b>
          <small>{Math.ceil(startIn / 1000)} soniyadan keyin bo'sh joylarga botlar qo'shiladi</small>
        </div>
      ) : (
        <div className="ld-codebox">
          <small>Xona kodi</small>
          <b>{snap.code.split('').map((d, i) => <span key={i}>{d}</span>)}</b>
          <button type="button" className="ld-btn ld-small" onClick={() => void share()}>{copied ? 'Nusxalandi ✓' : "Do'stlarga yuborish"}</button>
        </div>
      )}
      <div className="ld-seats">
        {snap.seats.map((s, i) => (
          <div key={i} className={`ld-seat ${s ? 'on' : ''} ${i === snap.you ? 'me' : ''}`} style={{ '--c': colors[i] } as CSSProperties}>
            <span className="ld-seat-av">{s ? s.av : '·'}</span>
            <b>{s ? (i === snap.you ? `${s.name} (siz)` : s.name) : 'Kutilmoqda…'}</b>
            <small>{s ? (s.bot ? 'bot' : i === snap.host ? 'xona egasi' : s.online ? 'tayyor' : 'ulanmoqda…') : ' '}</small>
            {isHost && s?.bot && (
              <button type="button" className="ld-x" aria-label="Botni olib tashlash" onClick={() => act('kick', i)}>×</button>
            )}
            {isHost && !s && !snap.open && (
              <button type="button" className="ld-addbot" onClick={() => act('bot')}>+ bot</button>
            )}
          </div>
        ))}
      </div>
      {!snap.open && (isHost ? (
        <button type="button" className="ld-btn ld-primary" disabled={count < 2} onClick={() => act('start')}>
          O'yinni boshlash ({count}/4)
        </button>
      ) : (
        <p className="ld-wait">Xona egasi o'yinni boshlashini kuting…</p>
      ))}
      {error && <p className="ld-err" role="alert">{error}</p>}
    </div>
  );
}

// ── O'yin
interface Anim { seat: number; tok: number; p: number }

function Game({ snap, colors, act, sfx, onAgain, onLeave }: {
  snap: Snap;
  colors: string[];
  act: (a: string, v?: number) => void;
  sfx: <K extends keyof typeof SFX>(k: K, ...a: Parameters<(typeof SFX)[K]>) => void;
  onAgain: () => void;
  onLeave: () => void;
}) {
  // Navbat bilan ishlanadigan holatlar: animatsiya tugamaguncha keyingisi ko'rsatilmaydi.
  const queue = useRef<Snap[]>([]);
  const lastSeq = useRef(0);
  const working = useRef(false);
  const [view, setView] = useState<Snap>(snap);
  const [tokens, setTokens] = useState<number[][]>(() => snap.game?.tokens.map((r) => [...r]) ?? []);
  const [rolling, setRolling] = useState<number | null>(null);
  const [hop, setHop] = useState<Anim | null>(null);
  const [toast, setToast] = useState('');
  const [bubbles, setBubbles] = useState<{ seat: number; e: string; n: number }[]>([]);
  const [pending, setPending] = useState(false);
  const toastTimer = useRef(0);
  const you = snap.you;
  const rot = (3 - you + 4) % 4;

  const say = useCallback((t: string) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1800);
  }, []);

  const run = useCallback(async () => {
    if (working.current) return;
    working.current = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    while (queue.current.length) {
      const s = queue.current.shift()!;
      const ev = s.ev;
      if (ev && s.seq > lastSeq.current && s.game) {
        if (ev.kind === 'roll' || ev.kind === 'pass') {
          setRolling(ev.seat);
          sfx('dice');
          buzz(8);
          setView((v) => ({ ...v, ev, game: v.game ? { ...v.game, dice: ev.dice } : v.game }));
          await wait(520);
          setRolling(null);
          if (ev.kind === 'pass' && ev.seat === you) say(ev.reason === 'three-sixes' ? 'Uchta 6 — navbat kuydi 🔥' : ev.dice === 6 ? 'Yurish yo‘q' : `${ev.dice} — yurish yo‘q, 6 kerak`);
          if (ev.kind === 'pass') await wait(450);
        } else if (ev.kind === 'move' && ev.tok != null && ev.from != null && ev.to != null) {
          const steps = ev.from === BASE ? [0] : Array.from({ length: ev.to - ev.from }, (_, i) => (ev.from as number) + i + 1);
          for (let i = 0; i < steps.length; i++) {
            setHop({ seat: ev.seat, tok: ev.tok, p: steps[i] });
            setTokens((t) => t.map((r, si) => (si === ev.seat ? r.map((p, ti) => (ti === ev.tok ? steps[i] : p)) : r)));
            sfx('step', i);
            await wait(STEP_MS);
          }
          setHop(null);
          if (ev.captured?.length) {
            sfx('capture');
            buzz([30, 40, 60]);
            say(ev.seat === you ? 'Urdingiz! Yana yurasiz 💥' : ev.captured.some((c) => c.seat === you) ? 'Toshingiz urildi 😬' : 'Urildi! 💥');
          } else if (ev.to === FINISH) {
            sfx('home');
            if (ev.seat === you) say('Tosh markazda! Yana yurasiz 🏠');
          }
        }
      }
      lastSeq.current = Math.max(lastSeq.current, s.seq);
      if (s.game) setTokens(s.game.tokens.map((r) => [...r]));
      setView(s);
      setPending(false);
    }
    working.current = false;
  }, [sfx, say, you]);

  useEffect(() => {
    queue.current.push(snap);
    void run();
    if (snap.react && !bubbles.some((b) => b.n === snap.react!.n)) {
      const b = snap.react;
      setBubbles((x) => [...x.slice(-5), b]);
      window.setTimeout(() => setBubbles((x) => x.filter((y) => y.n !== b.n)), 2200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap]);

  const g = view.game;
  const myTurn = !!g && g.turn === you && view.phase === 'play' && rolling === null && !hop;
  const canRoll = myTurn && g.phase === 'roll' && !pending;
  const movable = myTurn && g.phase === 'move' && !pending ? legalMoves(g) : [];

  // Navbat menga kelganda signal.
  const prevTurn = useRef(-1);
  useEffect(() => {
    if (!g || view.phase !== 'play') return;
    if (g.turn === you && g.phase === 'roll' && prevTurn.current !== you) {
      sfx('turn');
      buzz(15);
    }
    prevTurn.current = g.turn;
  }, [g, view.phase, you, sfx]);

  // Yagona yoki teng variant bo'lsa — o'zi yuradi.
  useEffect(() => {
    if (!movable.length || !g) return;
    const ps = new Set(movable.map((t) => g.tokens[you][t]));
    if (ps.size !== 1) return;
    const t = window.setTimeout(() => {
      setPending(true);
      act('move', movable[0]);
    }, 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.seq, movable.length]);

  // Navbat taymeri.
  const [now, setNow] = useState(Date.now());
  const turnEnd = useRef(0);
  useEffect(() => {
    turnEnd.current = Date.now() + view.left;
  }, [view.seq, view.left]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  const frac = view.left ? Math.max(0, Math.min(1, (turnEnd.current - now) / view.turnMs)) : 0;

  const doRoll = () => {
    if (!canRoll) return;
    setPending(true);
    act('roll');
  };
  const doMove = (tok: number) => {
    if (!movable.includes(tok)) return;
    setPending(true);
    act('move', tok);
  };

  // Burilgan taxtada o'rindiq qaysi burchakda ko'rinadi: 0 yuqori-chap, 1 yuqori-o'ng, 2 pastki-o'ng, 3 pastki-chap.
  const corner = (s: number) => (s + rot) % 4;
  const seatAt = (c: number) => [0, 1, 2, 3].find((s) => corner(s) === c)!;

  if (view.phase === 'done' && g) {
    return <Finish snap={view} colors={colors} onAgain={onAgain} onLeave={onLeave} sfx={sfx} />;
  }

  const panel = (c: number) => {
    const s = seatAt(c);
    const seat = view.seats[s];
    if (!seat || !g) return <div className="ld-panel empty" />;
    const turn = g.turn === s;
    const home = g.tokens[s].filter((p) => p === FINISH).length;
    const dice = rolling === s ? null : turn || view.ev?.seat === s ? (turn ? g.dice ?? (view.ev?.seat === s ? view.ev.dice : null) : null) : null;
    const bub = bubbles.filter((b) => b.seat === s).slice(-1)[0];
    return (
      <div className={`ld-panel ${turn ? 'turn' : ''} ${s === you ? 'me' : ''} ${c >= 2 ? 'low' : ''} ${c === 1 || c === 2 ? 'right' : ''}`} style={{ '--c': colors[s] } as CSSProperties}>
        <span className="ld-av">
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="20" className="ring-bg" />
            {turn && view.left > 0 && <circle cx="22" cy="22" r="20" className="ring" style={{ strokeDashoffset: `${125.6 * (1 - frac)}` }} />}
          </svg>
          <i>{seat.av}</i>
        </span>
        <span className="ld-who">
          <b>{s === you ? 'Siz' : seat.name}</b>
          <small>{seat.left ? 'chiqdi · bot' : seat.bot ? 'bot' : seat.auto ? 'bot yuryapti' : !seat.online ? 'uzildi…' : `🏠 ${home}/4`}</small>
        </span>
        {s === you ? (
          <button type="button" className={`ld-die-btn ${canRoll ? 'go' : ''}`} onClick={doRoll} disabled={!canRoll} aria-label="Zar tashlash">
            <Die value={rolling === s ? 0 : g.dice && turn ? g.dice : view.ev?.seat === s ? view.ev.dice : 0} rolling={rolling === s} />
          </button>
        ) : (
          <span className={`ld-die-slot ${turn ? 'on' : ''}`}>{(turn || rolling === s) && <Die value={dice ?? 0} rolling={rolling === s} />}</span>
        )}
        {bub && <span key={bub.n} className="ld-bubble">{bub.e}</span>}
      </div>
    );
  };

  const status = !g ? '' : g.turn === you
    ? g.phase === 'roll' ? (canRoll ? 'Navbat sizda — zarni bosing' : '…') : movable.length > 1 ? 'Qaysi toshni yurasiz? Belgilangan toshni bosing' : '…'
    : `${view.seats[g.turn]?.name ?? ''} yuryapti…`;

  return (
    <div className="ld-game">
      <div className="ld-row">{panel(0)}{panel(1)}</div>
      <div className="ld-board-wrap">
        <Board tokens={tokens} active={g?.active ?? []} colors={colors} rot={rot} movable={movable} you={you} hop={hop} onPick={doMove} turn={g?.turn ?? -1} />
      </div>
      <div className="ld-row">{panel(3)}{panel(2)}</div>
      <p className={`ld-status ${myTurn ? 'mine' : ''}`}>{status}</p>
      <div className="ld-reacts">
        {REACTIONS.map((e, i) => (
          <button key={e} type="button" onClick={() => act('react', i)} aria-label={`Reaksiya ${e}`}>{e}</button>
        ))}
      </div>
      {toast && <div className="ld-toast" role="status">{toast}</div>}
    </div>
  );
}

function Board({ tokens, active, colors, rot, movable, you, hop, onPick, turn }: {
  tokens: number[][];
  active: boolean[];
  colors: string[];
  rot: number;
  movable: number[];
  you: number;
  hop: Anim | null;
  onPick: (tok: number) => void;
  turn: number;
}) {
  const cells = useMemo(() => {
    const out: { x: number; y: number; fill?: string; star?: boolean; start?: number }[] = [];
    PATH.forEach(([x, y], i) => {
      const start = i % 13 === 0 ? i / 13 : undefined;
      out.push({ x, y, fill: start != null ? `var(--c${start})` : undefined, star: SAFE_CELLS.includes(i) && start == null, start });
    });
    HOME.forEach((col, s) => col.forEach(([x, y]) => out.push({ x, y, fill: `var(--c${s})` })));
    return out;
  }, []);

  // Bir katakdagi bir nechta tosh — biroz surilib, kichrayib turadi.
  const placed = useMemo(() => {
    const list: { seat: number; tok: number; x: number; y: number; k: number; n: number }[] = [];
    const groups = new Map<string, number>();
    tokens.forEach((row, s) => {
      if (!active[s]) return;
      row.forEach((p, t) => {
        const [x, y] = tokenPos(s, p, t);
        const key = p === BASE || p >= FINISH ? `${s}-${t}-${p}` : `${x},${y}`;
        const k = groups.get(key) ?? 0;
        groups.set(key, k + 1);
        list.push({ seat: s, tok: t, x, y, k, n: 0 });
      });
    });
    return list.map((it) => {
      const [x, y] = tokenPos(it.seat, tokens[it.seat][it.tok], it.tok);
      const p = tokens[it.seat][it.tok];
      const key = p === BASE || p >= FINISH ? `${it.seat}-${it.tok}-${p}` : `${x},${y}`;
      return { ...it, n: groups.get(key) ?? 1 };
    });
  }, [tokens, active]);

  // Tanlanadigan toshlar ustida chiziladi.
  const order = [...placed].sort((a, b) => Number(a.seat === you && movable.includes(a.tok)) - Number(b.seat === you && movable.includes(b.tok)) || Number(hop?.seat === a.seat && hop.tok === a.tok) - Number(hop?.seat === b.seat && hop.tok === b.tok));

  return (
    <svg className="ld-board" viewBox="-0.3 -0.3 15.6 15.6" role="img" aria-label="Ludo taxtasi">
      <defs>
        {colors.map((c, i) => (
          <radialGradient key={i} id={`ldg${i}`} cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="0.28" stopColor={c} />
            <stop offset="1" stopColor={c} stopOpacity="0.9" />
          </radialGradient>
        ))}
        <filter id="ldsh" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0.08" stdDeviation="0.08" floodColor="#000" floodOpacity="0.45" />
        </filter>
      </defs>
      <g transform={`rotate(${rot * 90} 7.5 7.5)`}>
        <rect x="-0.3" y="-0.3" width="15.6" height="15.6" rx="0.9" className="ld-plate" />
        {QUAD.map(([qx, qy], s) => (
          <g key={s} className={`ld-quad ${turn === s ? 'live' : ''} ${active[s] ? '' : 'off'}`}>
            <rect x={qx + 0.15} y={qy + 0.15} width="5.7" height="5.7" rx="0.75" fill={`var(--c${s})`} />
            <rect x={qx + 0.85} y={qy + 0.85} width="4.3" height="4.3" rx="0.6" className="ld-yard" />
            {[0, 1, 2, 3].map((t) => {
              const [x, y] = basePos(s, t);
              return <circle key={t} cx={x} cy={y} r="0.52" fill={`var(--c${s})`} opacity="0.28" />;
            })}
          </g>
        ))}
        {cells.map((c, i) => (
          <g key={i}>
            <rect x={c.x + 0.04} y={c.y + 0.04} width="0.92" height="0.92" rx="0.18" className="ld-cell" style={c.fill ? { fill: c.fill, opacity: c.start != null ? 0.95 : 0.78 } : undefined} />
            {c.star && <path d={starPath(c.x + 0.5, c.y + 0.5, 0.34, 0.15)} className="ld-star" />}
            {c.start != null && <path d={starPath(c.x + 0.5, c.y + 0.5, 0.3, 0.13)} className="ld-star on" />}
          </g>
        ))}
        {TRI.map((pts, s) => <polygon key={s} points={pts} fill={`var(--c${s})`} className="ld-tri" />)}
        <circle cx="7.5" cy="7.5" r="0.55" className="ld-hub" />
        {order.map((t) => {
          const can = t.seat === you && movable.includes(t.tok);
          const isHop = hop?.seat === t.seat && hop.tok === t.tok;
          const off = t.n > 1 ? (t.k - (t.n - 1) / 2) * 0.22 : 0;
          const sc = t.n > 1 ? 0.78 : 1;
          return (
            <g
              key={`${t.seat}-${t.tok}`}
              className={`ld-tok ${can ? 'can' : ''} ${isHop ? 'hop' : ''}`}
              style={{ transform: `translate(${t.x + off}px, ${t.y + off * 0.4}px) rotate(${-rot * 90}deg) scale(${sc})` }}
              onClick={() => can && onPick(t.tok)}
            >
              {can && <circle r="0.56" className="ld-tok-pulse" style={{ stroke: `var(--c${t.seat})` }} />}
              {can && <circle r="0.5" className="ld-tok-ring" />}
              <g className="ld-tok-body">
                <ellipse cx="0" cy="0.26" rx="0.3" ry="0.1" className="ld-tok-shadow" />
                <circle r="0.36" fill={`url(#ldg${t.seat})`} stroke="#fff" strokeWidth="0.07" filter="url(#ldsh)" />
                <circle r="0.15" fill="#fff" opacity="0.92" />
                <circle r="0.09" fill={`var(--c${t.seat})`} />
              </g>
              <circle r="0.6" fill="transparent" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function starPath(cx: number, cy: number, R: number, r: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(3)} ${(cy + Math.sin(a) * rad).toFixed(3)}`;
  }
  return `${d}Z`;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

function Die({ value, rolling }: { value: number; rolling: boolean }) {
  const [face, setFace] = useState(value || 1);
  useEffect(() => {
    if (!rolling) {
      if (value) setFace(value);
      return;
    }
    const t = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 70);
    return () => clearInterval(t);
  }, [rolling, value]);
  const v = rolling ? face : value || face;
  return (
    <span className={`ld-die ${rolling ? 'rolling' : ''} ${!value && !rolling ? 'idle' : ''}`}>
      <svg viewBox="0 0 100 100" aria-label={value ? `Zar: ${value}` : 'Zar'}>
        <rect x="4" y="4" width="92" height="92" rx="22" className="ld-die-face" />
        {(PIPS[v] ?? []).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" className="ld-pip" />)}
      </svg>
    </span>
  );
}

function Finish({ snap, colors, onAgain, onLeave, sfx }: { snap: Snap; colors: string[]; onAgain: () => void; onLeave: () => void; sfx: (k: 'win') => void }) {
  const places = snap.game?.places ?? [];
  const won = places[0] === snap.you;
  useEffect(() => {
    if (won) {
      sfx('win');
      buzz([40, 60, 40, 60, 120]);
    }
  }, [won, sfx]);
  const medal = ['🥇', '🥈', '🥉', '4'];
  return (
    <div className="ld-finish">
      {won && <Confetti colors={colors} />}
      <div className="ld-trophy" aria-hidden="true">{won ? '🏆' : places.indexOf(snap.you) === 1 ? '🥈' : '🎲'}</div>
      <h2>{won ? "G'alaba!" : `${snap.seats[places[0]]?.name ?? ''} g'olib`}</h2>
      <p className="ld-lead">{won ? 'Barcha 4 toshingiz birinchi bo‘lib markazda.' : `Siz ${places.indexOf(snap.you) + 1}-o'rin.`}</p>
      <ol className="ld-places">
        {places.map((s, i) => (
          <li key={s} style={{ '--c': colors[s], '--i': i } as CSSProperties} className={s === snap.you ? 'me' : ''}>
            <span className="ld-medal">{medal[i]}</span>
            <span className="ld-seat-av">{snap.seats[s]?.av}</span>
            <b>{s === snap.you ? 'Siz' : snap.seats[s]?.name}</b>
          </li>
        ))}
      </ol>
      {snap.host === snap.you ? (
        <button type="button" className="ld-btn ld-primary" onClick={onAgain}>Yana o'ynash</button>
      ) : (
        <p className="ld-wait">Xona egasi revansh boshlashi mumkin…</p>
      )}
      <button type="button" className="ld-btn ld-ghost" onClick={onLeave}>Menyuga qaytish</button>
    </div>
  );
}

function Confetti({ colors }: { colors: string[] }) {
  const bits = useMemo(() => Array.from({ length: 70 }, (_, i) => ({
    l: Math.random() * 100,
    d: Math.random() * 0.9,
    t: 2.2 + Math.random() * 1.6,
    r: Math.random() * 360,
    c: colors[i % colors.length],
    w: 6 + Math.random() * 6,
  })), [colors]);
  return (
    <div className="ld-confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <i key={i} style={{ left: `${b.l}%`, background: b.c, width: b.w, height: b.w * 0.45, animationDelay: `${b.d}s`, animationDuration: `${b.t}s`, transform: `rotate(${b.r}deg)` }} />
      ))}
    </div>
  );
}
