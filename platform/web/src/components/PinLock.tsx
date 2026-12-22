// «OTP Verification V7» uslubidagi PIN ekrani:
//  4 ta katak (faol katak qizil nur bilan) → to'g'ri kod kiritilsa kataklar 2×2 to'rga ko'chadi →
//  ular orasida chiziqlar chiziladi → kataklar markazga yig'ilib, yashil zarrachalar portlaydi →
//  «Muvaffaqiyatli» belgisi. Xato kodda kataklar qizarib silkinadi.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';
import { PIN_LEN, pinProblem } from '../engine/pin';
import { AuroraSky, type SkyPhase } from './AuroraSky';
import '../screens/aurora-login.css';

type Stage = 'input' | 'checking' | 'grid' | 'link' | 'collapse' | 'burst' | 'error';

export function PinPad({
  title,
  subtitle,
  successTitle = 'Muvaffaqiyatli tasdiqlandi',
  successNote = 'Himoyalangan',
  onSubmit,
  onSuccess,
  footer,
  resetKey,
  instant = false,
  onResult,
  badge,
  length: PIN_LENGTH = PIN_LEN,
}: {
  /** Raqamlar soni (eski, faqat qurilmadagi PIN — 4). */
  length?: number;
  badge?: React.ReactNode;
  title: string;
  subtitle: string;
  successTitle?: string;
  successNote?: string;
  /** true — to'g'ri (animatsiya va onSuccess); string — xato matni. */
  onSubmit: (pin: string) => Promise<true | string>;
  onSuccess: () => void;
  footer?: React.ReactNode;
  /** O'zgarsa — kiritish tozalanadi (masalan «takrorlang» bosqichiga o'tganda). */
  resetKey?: string | number;
  /** Oraliq qadam (masalan, yangi PIN birinchi marta): muvaffaqiyat animatsiyasisiz darhol onSuccess. */
  instant?: boolean;
  /** Natija ma'lum bo'lganda (maskot kayfiyati uchun). */
  onResult?: (ok: boolean) => void;
}) {
  const [pin, setPin] = useState('');
  const [stage, setStage] = useState<Stage>('input');
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    setPin('');
    setStage('input');
    setMessage('');
    input.current?.focus();
  }, [resetKey]);

  const particles = useMemo(
    () => Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.4;
      const d = 70 + Math.random() * 90;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 4 + Math.random() * 7, delay: Math.random() * 120, round: i % 3 === 0 };
    }),
    [],
  );

  const submit = async (value: string) => {
    setStage('checking');
    const res = await onSubmit(value);
    onResult?.(res === true);
    if (res !== true) {
      setMessage(res);
      setStage('error');
      if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
      at(520, () => {
        setPin('');
        setStage('input');
        input.current?.focus();
      });
      return;
    }
    if (navigator.vibrate) navigator.vibrate(12);
    if (instant) {
      onSuccess();
      return;
    }
    if (!motionAllowed()) {
      setStage('burst');
      at(500, onSuccess);
      return;
    }
    setStage('grid');
    at(480, () => setStage('link'));
    at(1020, () => setStage('collapse'));
    at(1320, () => setStage('burst'));
    at(2500, onSuccess);
  };

  // Raqam qo'shish/o'chirish — ekrandagi klaviatura va jismoniy klaviatura uchun umumiy.
  const type = (next: string) => {
    if (stage !== 'input' && stage !== 'error') return;
    const v = next.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(v);
    if (stage === 'error') setStage('input');
    if (v.length > 0) setMessage(''); // eski xato matni yangi urinishda qolmasin
    if (v.length === PIN_LENGTH) void submit(v);
  };
  const press = (k: string) => {
    if (navigator.vibrate) navigator.vibrate(6);
    if (k === 'del') type(pin.slice(0, -1));
    else type(pin + k);
  };

  const done = stage === 'burst';
  const busy = stage !== 'input' && stage !== 'error';
  return (
    <div className={`pin-card pin-st-${stage} pin-n${PIN_LENGTH}`} onClick={() => !busy && input.current?.focus()}>
      <span className="pin-grabber" aria-hidden="true" />
      {badge}
      <h2 className="pin-title">{done ? successTitle : title}</h2>
      <p className="pin-sub">{done ? (badge ? 'Ilova ochilmoqda…' : 'Xush kelibsiz! Ilova ochilmoqda…') : message || subtitle}</p>

      <div className="pin-stage">
        <input
          ref={input}
          className="pin-input"
          value={pin}
          inputMode="none"
          autoComplete="one-time-code"
          pattern="\d*"
          maxLength={PIN_LENGTH}
          aria-label="PIN kod"
          autoFocus
          disabled={busy}
          onChange={(e) => type(e.target.value)}
        />
        <svg className="pin-links" viewBox="-70 -70 140 140" aria-hidden="true">
          <path d="M-40 -40 H40" />
          <path d="M40 -40 V40" />
          <path d="M40 40 H-40" />
          <path d="M-40 40 V-40" />
        </svg>
        {Array.from({ length: PIN_LENGTH }, (_, i) => {
          const active = stage === 'input' && i === Math.min(pin.length, PIN_LENGTH - 1) && pin.length < PIN_LENGTH;
          // To'r tartibi: 0 1 / 3 2 — chiziqlar kvadrat bo'ylab aylanib chiziladi.
          const c = i % 4;
          const gx = c === 0 || c === 3 ? -40 : 40;
          const gy = c < 2 ? -40 : 40;
          return (
            <span
              key={i}
              className={`pin-box ${pin[i] ? 'filled' : ''} ${active ? 'active' : ''}`}
              style={{ '--rx': `${(i - (PIN_LENGTH - 1) / 2) * (PIN_LENGTH > 4 ? 48 : 58)}px`, '--gx': `${gx}px`, '--gy': `${gy}px`, '--i': i } as CSSProperties}
            >
              {/* PIN hech qachon ochiq ko'rsatilmaydi (yonidagilar ko'rmasin) — faqat nuqta. */}
              {pin[i] ? <b>•</b> : active ? <i className="pin-caret" /> : null}
            </span>
          );
        })}
        <span className="pin-core" aria-hidden="true" />
        <span className="pin-sparks" aria-hidden="true">
          {particles.map((p, i) => (
            <i
              key={i}
              className={p.round ? 'round' : ''}
              style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--s': `${p.s}px`, '--d': `${p.delay}ms` } as CSSProperties}
            />
          ))}
        </span>
        <span className="pin-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
      </div>

      {!done && <Keypad disabled={busy} canDelete={pin.length > 0} onPress={press} />}

      {done ? (
        <p className="pin-secure">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>
          {successNote}
        </p>
      ) : (
        <div className="pin-foot">{footer}</div>
      )}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/** Ekrandagi raqamli klaviatura: telefon klaviaturasi ochilishini kutmasdan bir bosishda kiritiladi. */
function Keypad({ onPress, disabled, canDelete }: { onPress: (k: string) => void; disabled: boolean; canDelete: boolean }) {
  const [hit, setHit] = useState<{ k: string; n: number } | null>(null);
  return (
    <div className="pin-pad" role="group" aria-label="Raqamlar">
      {KEYS.map((k, i) =>
        k === '' ? (
          <span key={i} aria-hidden="true" />
        ) : (
          <button
            key={k}
            type="button"
            className={`pin-key ${k === 'del' ? 'del' : ''} ${hit?.k === k ? 'hit' : ''}`}
            disabled={disabled || (k === 'del' && !canDelete)}
            aria-label={k === 'del' ? "O'chirish" : k}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault(); // fokus yashirin inputdan ketmasin
              setHit((h) => ({ k, n: (h?.n ?? 0) + 1 }));
              onPress(k);
            }}
            onClick={(e) => {
              if (e.detail === 0) onPress(k); // klaviatura (Enter/Space) bilan bosilganda
            }}
          >
            {hit?.k === k && <span key={hit.n} className="pin-ripple" aria-hidden="true" />}
            {k === 'del' ? (
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" />
                <path d="M17 9.5l-5 5M12 9.5l5 5" />
              </svg>
            ) : (
              <b>{k}</b>
            )}
          </button>
        ),
      )}
    </div>
  );
}

/** Ilova ochilganda PIN so'raydigan to'liq ekran. */
export function LockScreen({
  onUnlock,
  verify,
  onForgot,
  onSignOut,
  bio,
  length,
}: {
  onSignOut?: () => void;
  length?: number;
  onUnlock: () => void;
  verify: (pin: string) => Promise<true | string>;
  onForgot: () => void;
  /** Barmoq izi / Face ID yoqilgan bo'lsa: ochilishi bilan avtomatik so'raladi, tugma bilan qayta. */
  bio?: { label: string; run: () => Promise<true | string> };
}) {
  const [phase, setPhase] = useState<SkyPhase>('idle');
  const [bioMsg, setBioMsg] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const moodTimer = useRef(0);
  const asked = useRef(false);
  useEffect(() => () => clearTimeout(moodTimer.current), []);
  const runBio = async () => {
    if (!bio || bioBusy) return;
    setBioBusy(true);
    setBioMsg('');
    const r = await bio.run();
    setBioBusy(false);
    if (r === true) {
      setPhase('flood');
      if (navigator.vibrate) navigator.vibrate(12);
      onUnlock();
    } else setBioMsg(r);
  };
  useEffect(() => {
    if (!bio || asked.current) return;
    asked.current = true;
    const t = window.setTimeout(() => void runBio(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={`lock-screen lock-aur is-${phase}`} role="dialog" aria-modal="true" aria-label="Ilova qulfi">
      <AuroraSky phase={phase} />
      <header className="aur-top">
        <span className="aur-brand">APEXTRADER</span>
      </header>
      <PinPad
        badge={
          <span className="pl-orb" aria-hidden="true">
            <i className="pl-ring" /><i className="pl-ring r2" />
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.8" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /><circle cx="12" cy="15.5" r="1.3" fill="currentColor" /></svg>
          </span>
        }
        length={length}
        title="Xush kelibsiz"
        subtitle="Signallar osmonini ochish uchun PIN kodingizni kiriting."
        successTitle="Osmonga xush kelibsiz"
        successNote="Himoyalangan"
        onSubmit={verify}
        onSuccess={onUnlock}
        onResult={(ok) => {
          clearTimeout(moodTimer.current);
          setPhase(ok ? 'flood' : 'error');
          if (!ok) moodTimer.current = window.setTimeout(() => setPhase('idle'), 1500);
        }}
        footer={
          <>
            {bio && (
              <button type="button" className="pin-bio" onClick={() => void runBio()} disabled={bioBusy}>
                <FingerIcon />
                {bio.label} bilan ochish
              </button>
            )}
            {bioMsg && <small className="pin-bio-msg">{bioMsg}</small>}
            <button type="button" className="pin-forgot" onClick={onForgot}>
              PINni unutdingizmi?
            </button>
            {onSignOut && <button type="button" className="pin-forgot" onClick={onSignOut}>Hisobdan chiqish</button>}
          </>
        }
      />
    </div>
  );
}

export function FingerIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 11v3.5a6 6 0 0 1-1.2 3.6" />
      <path d="M8.6 9.4A3.5 3.5 0 0 1 15.5 11v2.2c0 2.2-.6 4.3-1.6 6.1" />
      <path d="M6 13.5V11a6 6 0 0 1 10.6-3.9" />
      <path d="M18 10.4c.1.5.2 1 .2 1.6v1.4c0 1.7-.3 3.3-.8 4.8" />
      <path d="M8.9 15.6c-.3 1.4-.9 2.7-1.7 3.8" />
      <path d="M4.7 8.3A8 8 0 0 1 19 6.2" />
    </svg>
  );
}

type SetupStep = 'current' | 'new' | 'confirm';

/** PIN o'rnatish / o'zgartirish / o'chirish oynasi. */
export function PinSetupSheet({
  mode,
  onClose,
  verifyCurrent,
  save,
  currentLength,
  currentText,
  cancelText = 'Bekor qilish',
}: {
  mode: 'set' | 'change' | 'off';
  currentText?: string;
  cancelText?: string;
  currentLength?: number;
  onClose: (changed: boolean) => void;
  /** Joriy PIN'ni tekshiradi; mode='off' da shu chaqiruvning o'zi PIN'ni o'chiradi. */
  verifyCurrent: (pin: string) => Promise<true | string>;
  save: (pin: string) => Promise<true | string>;
}) {
  const [step, setStep] = useState<SetupStep>(mode === 'set' ? 'new' : 'current');
  const [first, setFirst] = useState('');
  const [round, setRound] = useState(0);
  const go = (s: SetupStep) => {
    setStep(s);
    setRound((r) => r + 1);
  };

  const pad =
    step === 'current' ? (
      <PinPad
        key="current"
        length={currentLength}
        title="Joriy PIN kod"
        subtitle={currentText ?? (mode === 'off' ? "PINni o'chirish uchun joriy kodni kiriting." : 'Avval joriy PIN kodni kiriting.')}
        successTitle={mode === 'off' ? "PIN o'chirildi" : 'Tasdiqlandi'}
        successNote={mode === 'off' ? 'Ilova endi PIN so‘ramaydi' : 'Himoyalangan'}
        instant={mode !== 'off'}
        onSubmit={verifyCurrent}
        onSuccess={() => (mode === 'off' ? onClose(true) : go('new'))}
      />
    ) : step === 'new' ? (
      <PinPad
        key={`new-${round}`}
        title="Yangi PIN o'ylab toping"
        subtitle="6 ta raqam. Ilova ochilganda va 5 daqiqa ishlatilmaganda so'raladi."
        instant
        onSubmit={async (pin) => {
          const bad = pinProblem(pin);
          if (bad) return bad;
          setFirst(pin);
          return true;
        }}
        onSuccess={() => go('confirm')}
      />
    ) : (
      <PinPad
        key={`confirm-${round}`}
        title="PINni takrorlang"
        subtitle="Tasdiqlash uchun shu PINni yana bir marta kiriting."
        successTitle="PIN o'rnatildi"
        successNote="Ilova endi PIN bilan himoyalangan"
        onSubmit={async (pin) => {
          if (pin !== first) {
            window.setTimeout(() => go('new'), 900);
            return "PINlar mos kelmadi — qaytadan boshlaymiz.";
          }
          const r = await save(pin);
          if (r !== true) window.setTimeout(() => go('new'), 1600);
          return r;
        }}
        onSuccess={() => onClose(true)}
      />
    );

  // Portal: oyna profil sozlamalari ichida chizilsa, ota blokning backdrop-filter'i position:fixed'ni
  // o'sha blokka qamab, kartani qirqib qo'yardi. body'ga chizilganda har doim to'liq ekran.
  return createPortal(
    <div className="lock-screen sheet-mode" role="dialog" aria-modal="true" aria-label="PIN sozlamasi">
      {pad}
      <button type="button" className="pin-close" onClick={() => onClose(false)}>
        {cancelText}
      </button>
    </div>,
    document.body,
  );
}
