// Videodagi («Vela») kirish uslubi: qorong'i shisha karta orqasida xiralashgan ilova; PIN maydoni birinchi
// bosishda 4 ta katakka bo'linadi, raqam bir lahza ko'rinib nuqtaga aylanadi, «Tekshirilmoqda» →
// kataklar yashil «✓ Tasdiqlandi» maydoniga qo'shiladi → «Kirilmoqda» → karta eriydi, ilova ochiladi. Ovozlari bilan.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PIN_LENGTH } from '../engine/applock';
import { sfx } from '../engine/sfx';
import './vela.css';

type Stage = 'input' | 'checking' | 'ok' | 'signing' | 'error';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function VelaPin({
  onSubmit,
  onSuccess,
  footer,
  topRight,
}: {
  onSubmit: (pin: string) => Promise<true | string>;
  onSuccess: () => void;
  footer?: ReactNode;
  topRight?: ReactNode;
}) {
  const [pin, setPin] = useState('');
  const [stage, setStage] = useState<Stage>('input');
  const [split, setSplit] = useState(false);
  const [peek, setPeek] = useState(-1);
  const [msg, setMsg] = useState('');
  const timers = useRef<number[]>([]);
  const peekT = useRef(0);
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => (timers.current.forEach(clearTimeout), clearTimeout(peekT.current)), []);

  const submit = async (v: string) => {
    setStage('checking');
    sfx.verify();
    const [res] = await Promise.all([onSubmit(v), new Promise((r) => setTimeout(r, 650))]);
    if (res !== true) {
      sfx.error();
      setMsg(res);
      setStage('error');
      if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
      at(700, () => {
        setPin('');
        setStage('input');
      });
      return;
    }
    if (navigator.vibrate) navigator.vibrate(12);
    sfx.success();
    setStage('ok');
    at(850, () => setStage('signing'));
    at(1500, () => sfx.open());
    at(1650, onSuccess);
  };

  const press = (k: string) => {
    if (stage !== 'input' && stage !== 'error') return;
    if (k === 'del') {
      sfx.tick();
      setPin((p) => p.slice(0, -1));
      return;
    }
    if (pin.length >= PIN_LENGTH) return;
    if (!split) {
      setSplit(true);
      sfx.split();
    }
    sfx.tick();
    if (stage === 'error') setStage('input');
    setMsg('');
    const v = pin + k;
    setPin(v);
    setPeek(v.length - 1);
    clearTimeout(peekT.current);
    peekT.current = window.setTimeout(() => setPeek(-1), 450);
    if (v.length === PIN_LENGTH) at(180, () => void submit(v));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const merged = stage === 'ok' || stage === 'signing' || !split;
  const busy = stage === 'checking' || stage === 'ok' || stage === 'signing';
  return (
    <div className={`vl-wrap vl-st-${stage}`}>
      <section className="vl-card">
        <span className="vl-logo" aria-hidden="true"><img src="./apex-badge.svg" alt="" width={22} height={22} /></span>
        <h1>{stage === 'input' && !split ? 'ApexTrader’ga kirish' : 'PIN tasdiqlash'}</h1>
        <p className="vl-sub">{stage === 'ok' || stage === 'signing' ? 'Kod qabul qilindi.' : msg || 'Hisobingizni ochish uchun 4 xonali PIN kodni kiriting.'}</p>
        <div className="vl-label"><span>PIN kod</span>{topRight}</div>
        <div className={`vl-otp ${merged ? 'merged' : 'split'}`} role="group" aria-label="PIN kod">
          <span className="vl-otp-ok" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            Tasdiqlandi
          </span>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`vl-box ${pin[i] ? 'on' : ''} ${i === pin.length && stage === 'input' && split ? 'cur' : ''}`} style={{ '--i': i } as CSSProperties}>
              {pin[i] ? (peek === i ? <b>{pin[i]}</b> : <i className="dot" />) : !split ? <i className="dot ghost" /> : null}
            </span>
          ))}
        </div>
        <button type="button" className="vl-btn" disabled>
          {stage === 'checking' ? <><i className="vl-spin" /> Tekshirilmoqda</> : stage === 'ok' || stage === 'signing' ? <><i className="vl-spin" /> Kirilmoqda</> : 'Tasdiqlash'}
        </button>
        <div className="vl-foot">{footer}</div>
      </section>
      <div className="vl-pad" role="group" aria-label="Raqamlar">
        {KEYS.map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={k}
              type="button"
              className={`vl-key ${k === 'del' ? 'del' : ''}`}
              disabled={busy || (k === 'del' && !pin)}
              aria-label={k === 'del' ? "O'chirish" : k}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                press(k);
              }}
              onClick={(e) => e.detail === 0 && press(k)}
            >
              {k === 'del' ? (
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" /><path d="M17 9.5l-5 5M12 9.5l5 5" /></svg>
              ) : (
                k
              )}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
