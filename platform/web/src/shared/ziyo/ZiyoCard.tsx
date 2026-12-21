// Ziyo yordamchi kartasi: ekran burchagidagi maskot tugmasi → «Salom» kartasi → chips, matn va mikrofonli panel.
// Ilovaga bog'liq emas: chips, matnlar va nima bo'lishi props orqali beriladi (Safar AI, ApexTrader va boshqalar).
// «Aql va xotira» (egasi 2026-12-18): `ask` berilsa, yozilgan har qanday savolga maskot kartaning o'zida javob beradi.
// Suhbat qurilmada saqlanadi (oxirgi 40 xabar) va har savolda tarix sifatida yuboriladi — maskot avvalgi gaplarni eslaydi.
// Javob oxiridagi {{go:id}} teglari kartada «bo'limni ochish» tugmasiga aylanadi (id — `actions` dagi kalit).
// Harakat uslubi: 3D «bosiladigan» tugmalar, prujinali paydo bo'lish, uchqunlar, xatoda qisqa chayqalish
// (6 px, 3 marta, 0.3 s). «Kamroq harakat» yoqilgan bo'lsa — faqat yumshoq paydo bo'lish.
import { type FormEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ZiyoMascot, type ZiyoMood, type ZiyoVariant } from './ZiyoMascot';
import { reducedMotion } from '../../engine/reduce-motion';

export type ZiyoChip = { id: string; label: string; icon?: ReactNode };
export type ZiyoSfx = 'open' | 'tap' | 'error' | 'close';
export type ZiyoTurn = { role: 'user' | 'bot'; text: string; ts: number; error?: boolean };
/** Savolga javob: matn bo'laklarini onDelta orqali uzatadi. Xato bo'lsa — Error (message foydalanuvchiga ko'rinadi). */
export type ZiyoAsk = (question: string, history: ZiyoTurn[], onDelta: (text: string) => void, signal: AbortSignal) => Promise<void>;
export type ZiyoAction = { label: string; run: (api: ZiyoApi) => void };
export type ZiyoApi = {
  close: () => void;
  /** Maskot nomidan qisqa javob pufakchasi. */
  say: (text: string) => void;
  setText: (text: string) => void;
  focus: () => void;
  oops: () => void;
};

type Props = {
  name?: string;
  /** Maskot ko'rinishi ilova belgisiga mos: 'safar', 'apex' yoki umumiy 'ziyo'. */
  variant?: ZiyoVariant;
  tagline: string;
  cta: string;
  question: string;
  chips: ZiyoChip[];
  placeholder: string;
  onChip: (id: string, api: ZiyoApi) => void;
  /** false qaytarsa — so'rov tushunilmadi: maydon chayqaladi. */
  onSubmit: (text: string, api: ZiyoApi) => boolean | void;
  onMic?: (api: ZiyoApi) => void;
  listening?: boolean;
  hidden?: boolean;
  sfx?: (k: ZiyoSfx) => void;
  /** Ilova uchun rang mavzusi klassi (masalan «zy-theme-safar»). */
  theme?: string;
  storageKey?: string;
  /** Maskotning «aqli»: berilsa, yozilgan savollar shu funksiyaga boradi (onSubmit o'rniga). */
  ask?: ZiyoAsk;
  /** {{go:id}} teglari uchun tugmalar. */
  actions?: Record<string, ZiyoAction>;
  /** Javob matnini chizish (masalan [fr]…[/fr] ni ajratib ko'rsatish). */
  renderText?: (text: string) => ReactNode;
};

const MEMORY_MAX = 40;
const HISTORY_MAX = 20;

/** Javobdagi {{go:id}} teglarini ajratadi; oqim davomida chala teg ko'rinmaydi. */
export function parseAnswer(raw: string): { text: string; go: string[] } {
  const go: string[] = [];
  const text = raw
    .replace(/\{\{\s*go:([a-z0-9_-]+)\s*\}\}/gi, (_, id: string) => {
      if (!go.includes(id.toLowerCase())) go.push(id.toLowerCase());
      return '';
    })
    .replace(/\{\{[^}]*$/, '')
    .replace(/[ \t]+$/gm, '')
    .trim();
  return { text, go };
}

function loadTurns(key: string): ZiyoTurn[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter((t): t is ZiyoTurn => !!t && typeof t === 'object' && (t.role === 'user' || t.role === 'bot') && typeof t.text === 'string')
      .slice(-MEMORY_MAX);
  } catch {
    return [];
  }
}

const motionOk = () => typeof window !== 'undefined' && !reducedMotion();

export function ZiyoCard(p: Props) {
  const name = p.name ?? 'Ziyo';
  const seenKey = `${p.storageKey ?? 'ziyo'}.seen`;
  const chatKey = `${p.storageKey ?? 'ziyo'}.chat`;
  const [turns, setTurns] = useState<ZiyoTurn[]>(() => (p.ask ? loadTurns(chatKey) : []));
  const [busy, setBusy] = useState(false);
  const [stream, setStream] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<'hello' | 'chat'>('hello');
  const [text, setTextState] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [hop, setHop] = useState(0);
  const [shake, setShake] = useState(0);
  const [mood, setMood] = useState<ZiyoMood>('idle');
  const [peek, setPeek] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const moodTimer = useRef(0);

  const flash = useCallback((m: ZiyoMood, ms = 1200) => {
    window.clearTimeout(moodTimer.current);
    setMood(m);
    moodTimer.current = window.setTimeout(() => setMood('idle'), ms);
  }, []);

  // Birinchi marta: 1.6 s dan keyin maskot yonida «Salom!» pufakchasi 4 s ko'rinadi.
  useEffect(() => {
    let seen = false;
    try {
      seen = !!localStorage.getItem(seenKey);
    } catch {
      /* e'tiborsiz */
    }
    if (seen) return;
    const a = window.setTimeout(() => setPeek(true), 1600);
    const b = window.setTimeout(() => setPeek(false), 5600);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [seenKey]);

  useEffect(() => {
    if (!p.ask) return;
    try {
      localStorage.setItem(chatKey, JSON.stringify(turns.filter((t) => !t.error).slice(-MEMORY_MAX)));
    } catch {
      /* e'tiborsiz */
    }
  }, [turns, chatKey, p.ask]);

  // Pastga faqat yangi xabar kelganda va foydalanuvchi pastda turgan bo'lsa suriladi —
  // yuqoridagi xabarlarni o'qiyotganda ro'yxat «tortib» ketmaydi.
  const pinned = useRef(true);
  const lastCount = useRef(0);
  useLayoutEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const count = turns.length + (stream !== null ? 1 : 0);
    const grew = count !== lastCount.current;
    lastCount.current = count;
    if (grew && pinned.current) el.scrollTop = el.scrollHeight;
  }, [turns, stream, open]);
  const onLogScroll = () => {
    const el = logRef.current;
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  useEffect(() => () => abortRef.current?.abort(), []);

  const close = useCallback(() => {
    setOpen(false);
    setNote(null);
    p.sfx?.('close');
  }, [p]);

  const oops = useCallback(() => {
    setShake((n) => n + 1);
    flash('oops', 900);
    const f = formRef.current;
    if (f && motionOk()) {
      f.classList.remove('zy-shake');
      void f.offsetWidth;
      f.classList.add('zy-shake');
    }
    p.sfx?.('error');
  }, [flash, p]);

  const api: ZiyoApi = {
    close,
    say: (t) => {
      setNote(t);
      setHop((n) => n + 1);
      flash('happy');
    },
    setText: (t) => setTextState(t),
    focus: () => window.setTimeout(() => inputRef.current?.focus(), 30),
    oops,
  };

  const doOpen = () => {
    let seen = false;
    try {
      seen = !!localStorage.getItem(seenKey);
      localStorage.setItem(seenKey, '1');
    } catch {
      /* e'tiborsiz */
    }
    setPeek(false);
    setStage(seen ? 'chat' : 'hello');
    setOpen(true);
    setHop((n) => n + 1);
    flash('happy');
    p.sfx?.('open');
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return oops();
    p.sfx?.('tap');
    if (p.ask) {
      if (busy) return;
      setTextState('');
      void think(t);
      return;
    }
    if (p.onSubmit(t, api) === false) return oops();
    setTextState('');
    setHop((n) => n + 1);
  };

  async function think(q: string) {
    const ask = p.ask;
    if (!ask) return;
    const history = turns.filter((x) => !x.error).slice(-HISTORY_MAX);
    pinned.current = true;
    setTurns((v) => [...v, { role: 'user' as const, text: q, ts: Date.now() }].slice(-MEMORY_MAX));
    setNote(null);
    setBusy(true);
    setStream('');
    window.clearTimeout(moodTimer.current);
    setMood('think');
    const ac = new AbortController();
    abortRef.current = ac;
    let acc = '';
    try {
      await ask(q, history, (d) => {
        acc += d;
        setStream(acc);
      }, ac.signal);
      if (!acc.trim()) throw new Error('Javob kelmadi. Qayta urinib ko‘ring.');
      setTurns((v) => [...v, { role: 'bot' as const, text: acc.trim(), ts: Date.now() }].slice(-MEMORY_MAX));
      setHop((n) => n + 1);
      flash('happy');
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
      const msg = e instanceof Error && e.message ? e.message : 'Kutilmagan xato yuz berdi.';
      setTurns((v) => [...v, { role: 'bot' as const, text: msg, ts: Date.now(), error: true }].slice(-MEMORY_MAX));
      oops();
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
      setBusy(false);
      setStream(null);
    }
  }

  const forget = () => {
    abortRef.current?.abort();
    setTurns([]);
    setNote(null);
    setShake((n) => n + 1);
    p.sfx?.('tap');
    try {
      localStorage.removeItem(chatKey);
    } catch {
      /* e'tiborsiz */
    }
  };

  const bubble = (raw: string, key: string, err?: boolean, live?: boolean, fresh?: boolean) => {
    const a = parseAnswer(raw);
    return (
      <div key={key} className={`zy-msg zy-bot ${err ? 'zy-err' : ''} ${fresh ? 'zy-new' : ''}`}>
        <div className="zy-say">{a.text ? (p.renderText && !err ? p.renderText(a.text) : a.text) : <span className="zy-typing"><i /><i /><i /></span>}</div>
        {!live && !err && a.go.length > 0 && (
          <div className="zy-acts">
            {a.go
              .filter((id) => p.actions?.[id])
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  className="zy-act zy-3d"
                  onClick={() => {
                    p.sfx?.('tap');
                    p.actions?.[id].run(api);
                  }}
                >
                  {p.actions?.[id].label} <span aria-hidden="true">→</span>
                </button>
              ))}
          </div>
        )}
      </div>
    );
  };

  const talking = turns.length > 0 || busy;
  // Xabarlar ro'yxati faqat suhbat o'zgarganda qayta quriladi (har harf yozilganda emas).
  const openedAt = useRef(0);
  if (!open) openedAt.current = Date.now();
  const log = useMemo(
    () =>
      turns.map((t, i) => {
        const fresh = t.ts > openedAt.current;
        return t.role === 'user' ? (
          <div key={`${t.ts}-${i}`} className={`zy-msg zy-me ${fresh ? 'zy-new' : ''}`}>
            <div className="zy-say">{t.text}</div>
          </div>
        ) : (
          bubble(t.text, `${t.ts}-${i}`, t.error, false, fresh)
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turns],
  );

  const liveMood: ZiyoMood = p.listening ? 'listen' : busy ? 'think' : mood !== 'idle' ? mood : text ? 'think' : 'idle';

  if (p.hidden && !open) return null;
  return (
    <div className={`zy-root ${p.theme ?? ''}`}>
      {!open && (
        <button type="button" className="zy-launch" onClick={doOpen} aria-label={`${name} — yordamchini ochish`}>
          <ZiyoMascot size={44} mood="idle" variant={p.variant} hop={hop} />
          {peek && <span className="zy-peek">Salom! Men {name}</span>}
        </button>
      )}
      {open && (
        <>
          <div className="zy-back" onClick={close} />
          <section className={`zy-card zy-${stage}`} role="dialog" aria-label={`${name} yordamchi`}>
            <div className="zy-glow" aria-hidden="true" />
            <button type="button" className="zy-x" onClick={close} aria-label="Yopish">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            {stage === 'hello' ? (
              <div className="zy-hello">
                <ZiyoMascot size={96} mood={liveMood} variant={p.variant} hop={hop} shake={shake} className="zy-hero" />
                <h2>Salom, men {name}</h2>
                <p>{p.tagline}</p>
                <button
                  type="button"
                  className="zy-cta zy-3d"
                  onClick={() => {
                    setStage('chat');
                    setHop((n) => n + 1);
                    p.sfx?.('tap');
                    api.focus();
                  }}
                >
                  {p.cta} <span aria-hidden="true">→</span>
                </button>
              </div>
            ) : (
              <div className="zy-chat">
                <header className="zy-head">
                  <ZiyoMascot size={34} mood={liveMood} variant={p.variant} hop={hop} shake={shake} />
                  <div>
                    <b>{name}</b>
                    <small>{p.ask ? (talking ? 'Suhbatimizni eslab qolaman' : p.tagline) : p.tagline}</small>
                  </div>
                  {p.ask && turns.length > 0 && (
                    <button type="button" className="zy-forget" onClick={forget} aria-label="Suhbat xotirasini tozalash" title="Xotirani tozalash">
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                      </svg>
                    </button>
                  )}
                </header>
                {talking ? (
                  <div className="zy-log" ref={logRef} onScroll={onLogScroll} aria-live="polite">
                    {log}
                    {stream !== null && bubble(stream, 'live', false, true, true)}
                  </div>
                ) : (
                  <h3>{p.question}</h3>
                )}
                {note && (
                  <p className="zy-note" role="status">
                    {note}
                  </p>
                )}
                <div className={`zy-chips ${talking ? 'zy-mini' : ''}`}>
                  {p.chips.map((c, i) => (
                    <button
                      key={c.id}
                      type="button"
                      className="zy-chip zy-3d"
                      style={{ animationDelay: `${60 + i * 55}ms` }}
                      onClick={() => {
                        p.sfx?.('tap');
                        setHop((n) => n + 1);
                        flash('happy');
                        p.onChip(c.id, api);
                      }}
                    >
                      {c.icon}
                      {c.label}
                    </button>
                  ))}
                </div>
                <form ref={formRef} className="zy-form" onSubmit={submit} onAnimationEnd={(e) => e.currentTarget.classList.remove('zy-shake')}>
                  <input
                    ref={inputRef}
                    value={text}
                    onChange={(e) => setTextState(e.target.value)}
                    placeholder={p.placeholder}
                    enterKeyHint="send"
                    aria-label={p.placeholder}
                  />
                  {text.trim() ? (
                    <button type="submit" className="zy-round zy-3d" aria-label="Yuborish">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h13M13 6l6 6-6 6" />
                      </svg>
                    </button>
                  ) : (
                    p.onMic && (
                      <button
                        type="button"
                        className={`zy-round zy-3d ${p.listening ? 'on' : ''}`}
                        aria-label="Ovoz bilan aytish"
                        aria-pressed={!!p.listening}
                        onClick={() => p.onMic?.(api)}
                      >
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="3" width="6" height="12" rx="3" />
                          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                        </svg>
                      </button>
                    )
                  )}
                </form>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
