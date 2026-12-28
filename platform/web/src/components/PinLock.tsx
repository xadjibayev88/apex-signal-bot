// PIN ekrani (egasi 2026-12-26, Instagram namunasi): shisha domino toshlari. Har raqamda toshga munchoq tushadi va shar
// tortiladi, oxirgisida shar qatorni yiqitadi: to'g'ri kod — toshlar yashil bo'lib, ekran markazida tasdiqlash tugmasiga
// yig'iladi; xato — qizarib silkinadi va qayta turadi. PIN hech qachon ochiq ko'rsatilmaydi. Sahna — ui/pinStage.ts, ko'rinish — ui/pin.css.
import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PIN_LEN, pinProblem } from '../engine/pin';
import { reducedMotion } from '../engine/reduce-motion';
import { currentSkin } from '../engine/theme';
import { failed, haptic, succeeded } from '../engine/tgui';
import { uiSound } from '../engine/uisound';
import { useSkin } from '../nx/useSkin';
import { pinStage, type PinStage } from '../ui/pinStage';
import { Ic } from './Icons';

type Stage = 'input' | 'checking' | 'error' | 'ok';
/** alive — hali kerakmi (PIN bilan ochilib ketgan bo'lsa barmoq izi so'ralmaydi). */
export type BioKey = { label: string; face?: boolean; run: (alive?: () => boolean) => Promise<true | string> };

/** To'liq ekranli fon va joylashuv: qulf, PIN qo'yish, tiklash — hammasi shu qobiqda. */
export function VaultScreen({ label, children, top, onCancel, cancelText = 'Bekor qilish' }: { label: string; children?: ReactNode; top?: ReactNode; onCancel?: () => void; cancelText?: string }) {
  return (
    <div className="vault" role="dialog" aria-modal="true" aria-label={label} aria-busy={children ? undefined : true}>
      {top && <header className="vault-top">{top}</header>}
      {children}
      {onCancel && <button type="button" className="vault-cancel" onClick={onCancel}>{cancelText}</button>}
    </div>
  );
}

/** Klavish ohangi har raqamda bir pog'ona ko'tariladi. */
const STEPS = [1, 1.122, 1.26, 1.498, 1.682, 2];

/** Toshlar sahnasi: yengil rejimda ham jonli, faqat «Kam harakat» tinchitadi. Faqat bezak: holat ekrandagi matn va yashirin maydonda aytiladi. */
function Stones({ n, lit, stage }: { n: number; lit: number; stage: MutableRefObject<PinStage | null> }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const skin = useSkin();
  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const s = pinStage(el, n, currentSkin(), reducedMotion());
    stage.current = s;
    const ro = new ResizeObserver(() => s.resize());
    ro.observe(el);
    return () => { ro.disconnect(); s.destroy(); stage.current = null; };
  }, [n, stage]);
  useEffect(() => stage.current?.skin(skin), [skin, stage]);
  useEffect(() => stage.current?.count(lit), [lit, stage]);
  return <canvas ref={cv} aria-hidden="true" />;
}

export function PinPad({
  title, subtitle, successTitle = 'Tasdiqlandi', successNote = 'Himoyalangan', onSubmit, onSuccess, footer, resetKey, instant = false, bio, length = PIN_LEN,
}: {
  /** Raqamlar soni: PIN — 4, Telegram kodi va eski PIN — 6. */
  length?: number;
  title: string;
  subtitle: string;
  successTitle?: string;
  successNote?: string;
  /** true — to'g'ri (animatsiya va onSuccess); string — xato matni. */
  onSubmit: (pin: string) => Promise<true | string>;
  onSuccess: () => void;
  footer?: ReactNode;
  /** O'zgarsa — kiritish tozalanadi. */
  resetKey?: string | number;
  /** Oraliq qadam: ochilish animatsiyasisiz darhol onSuccess. */
  instant?: boolean;
  /** Barmoq izi / Face ID tugmasi klaviaturaning chap pastida turadi. */
  bio?: BioKey;
}) {
  const [pin, setPin] = useState('');
  const [stage, setStage] = useState<Stage>('input');
  const [message, setMessage] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const [slow, setSlow] = useState(false); // javob kechiksa — «Tekshirilmoqda…»
  const input = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const bioOk = useRef(false);
  const stones = useRef<PinStage | null>(null);
  const gone = useRef(false);
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => { gone.current = false; return () => { gone.current = true; timers.current.forEach(clearTimeout); }; }, []);
  useEffect(() => { setPin(''); setStage('input'); setMessage(''); input.current?.focus(); }, [resetKey]);

  const open = async () => {
    setSlow(false);
    await stones.current?.ok();
    if (gone.current) return;
    setStage('ok');
    succeeded();
    at(reducedMotion() ? 420 : 560, onSuccess);
  };
  const submit = async (value: string) => {
    setStage('checking');
    if (!instant) stones.current?.strike();
    const late = window.setTimeout(() => setSlow(true), 950);
    const res = await onSubmit(value);
    clearTimeout(late);
    setSlow(false);
    if (gone.current) return;
    if (res !== true && bioOk.current) return void open();   // shu orada barmoq izi o'tgan: server allaqachon ochiq
    if (res !== true) {
      await stones.current?.bad(() => { setMessage(res); setStage('error'); failed(); navigator.vibrate?.([20, 40, 20]); });
      if (gone.current) return;
      setMessage(res);
      setPin(''); setStage('input'); input.current?.focus();
      return;
    }
    if (instant) { haptic('light'); onSuccess(); } else void open();
  };
  const type = (next: string) => {
    if (stage !== 'input') return;
    const v = next.replace(/\D/g, '').slice(0, length);
    if (v !== pin) uiSound('key', { rate: v.length < pin.length ? 0.8 : STEPS[v.length - 1] });
    setPin(v);
    if (v.length) setMessage(''); // eski xato matni yangi urinishda qolmasin
    if (v.length === length) void submit(v);
  };
  const press = (k: string) => { haptic('light'); type(k === 'del' ? pin.slice(0, -1) : pin + k); };
  const now = useRef<Stage | 'gone'>(stage);
  if (now.current !== 'gone') now.current = stage;
  useEffect(() => { now.current = stage; return () => { now.current = 'gone'; }; }, [stage]);
  const runBio = async () => {
    if (!bio || bioBusy || stage !== 'input') return;
    setBioBusy(true);
    setMessage('');
    const r = await bio.run(() => now.current === 'input');
    const st = now.current as Stage | 'gone';
    if (st === 'gone' || st === 'ok') return;
    setBioBusy(false);
    if (r !== true) { if (st === 'input') setMessage(r); return; }
    if (st === 'checking') { bioOk.current = true; return; }   // PIN javobi kelgach ochiladi
    timers.current.forEach(clearTimeout);
    setStage('checking');
    void open();
  };
  const asked = useRef(false);
  useEffect(() => {
    if (!bio || asked.current) return;
    asked.current = true;
    const t = window.setTimeout(() => void runBio(), 450); // ekran ochilishi bilan o'zi so'raydi
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = stage !== 'input';
  return (
    <div className={`vault-pad st-${stage}`} onClick={() => !busy && input.current?.focus()}>
      <div className="vault-head">
        <h2>{title}</h2>
        <p key={message || (slow ? 'w' : 's')} className={message ? 'bad' : ''} role={message ? 'alert' : undefined}>{message || (slow ? 'Tekshirilmoqda…' : subtitle)}</p>
      </div>
      <div className="vault-stage" data-n={length}>
        <Stones n={length} lit={pin.length} stage={stones} />
        <input ref={input} value={pin} inputMode="none" autoComplete="off" maxLength={length} aria-label="PIN kod" autoFocus readOnly={busy} onChange={(e) => type(e.target.value)} />
      </div>
      <div className="vault-keys" role="group" aria-label="Raqamlar">
        {KEYS.map((k, i) => {
          const st = { '--i': i } as CSSProperties;
          if (k === 'bio') return bio
            ? <button key={k} type="button" className="vault-key soft" style={st} disabled={busy || bioBusy} aria-label={`${bio.label} bilan ochish`} onClick={() => void runBio()}>{bio.face ? <FaceIcon size={30} /> : <FingerIcon size={30} />}</button>
            : <span key={k} aria-hidden="true" />;
          return (
            <Key key={k} k={k} style={st} disabled={busy || (k === 'del' && !pin)} onPress={press} />
          );
        })}
      </div>
      <div className="vault-foot">{footer}</div>
      {stage === 'ok' && (
        <div className="vault-done" role="status">
          <div className="vault-pill">
            <span className="vp-ok" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5.2 12.8l4.5 4.4L19 7.4" /></svg></span>
            <b>{successTitle}</b>
            <span className="vp-go" aria-hidden="true"><Ic name="arrow" size={20} /></span>
          </div>
          <p>{successNote}</p>
        </div>
      )}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

function Key({ k, onPress, disabled, style }: { k: string; onPress: (k: string) => void; disabled: boolean; style: CSSProperties }) {
  const [hit, setHit] = useState(0);
  return (
    <button type="button" data-sfx="off" className={`vault-key ${k === 'del' ? 'soft' : ''}`} style={style} disabled={disabled} aria-label={k === 'del' ? "O'chirish" : k}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault(); // fokus yashirin inputdan ketmasin
        setHit((n) => n + 1);
        onPress(k);
      }}
      onClick={(e) => { if (e.detail === 0) onPress(k); /* klaviatura (Enter/Space) */ }}>
      {hit > 0 && <span key={hit} className="vault-ripple" aria-hidden="true" />}
      {k === 'del' ? (
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" /><path d="M17 9.5l-5 5M12 9.5l5 5" /></svg>
      ) : <b>{k}</b>}
    </button>
  );
}

/** Ilova ochilganda PIN so'raydigan to'liq ekran. */
export function LockScreen({ onUnlock, verify, onForgot, onSignOut, bio, length }: {
  onSignOut?: () => void;
  length?: number;
  onUnlock: () => void;
  verify: (pin: string) => Promise<true | string>;
  onForgot: () => void;
  bio?: BioKey;
}) {
  return (
    <VaultScreen label="Ilova qulfi" top={<b>Apexory</b>}>
      <PinPad
        length={length}
        title="PIN kodni kiriting"
        subtitle={bio ? `Yoki ${bio.label} bilan oching` : 'Hisobingiz shu kod bilan himoyalangan'}
        successTitle="Xush kelibsiz"
        successNote="Ilova ochilmoqda"
        onSubmit={verify}
        onSuccess={onUnlock}
        bio={bio}
        footer={<>
          <button type="button" onClick={onForgot}>PINni unutdim</button>
          {onSignOut && <button type="button" onClick={onSignOut}>Hisobdan chiqish</button>}
        </>}
      />
    </VaultScreen>
  );
}

/** PIN qo'yilgach yoki ochilgach: barmoq izi / Face ID ni bir bosishda yoqish taklifi. */
export function BioOffer({ label, face, enable, onClose }: { label: string; face?: boolean; enable: () => Promise<true | string>; onClose: () => void }) {
  const [st, setSt] = useState<'ask' | 'busy' | 'ok'>('ask');
  const [err, setErr] = useState('');
  const run = async () => {
    setSt('busy'); setErr('');
    const r = await enable();
    if (r === true) { setSt('ok'); haptic('medium'); window.setTimeout(onClose, 1300); } else { setSt('ask'); setErr(r); }
  };
  return createPortal(
    <VaultScreen label={`${label} ni yoqish`}>
      <div className={`vault-offer st-${st}`}>
        <span className="vault-scan" aria-hidden="true">{face ? <FaceIcon size={92} /> : <FingerIcon size={92} />}<i /></span>
        <h2>{st === 'ok' ? `${label} yoqildi` : `${label} bilan oching`}</h2>
        <p>{st === 'ok' ? 'Keyingi safar PIN terish shart emas.' : 'Ilova bir tegishda ochiladi. PIN kod zaxira usul bo\'lib qoladi.'}</p>
        {err && <p className="nx-err" role="alert"><Ic name="warning" size={15} /> {err}</p>}
        {st !== 'ok' && <>
          <button type="button" className="nx-btn" disabled={st === 'busy'} onClick={() => void run()}><span>{st === 'busy' ? 'Kutilmoqda…' : 'Yoqish'}</span><span className="nx-btn-ic"><Ic name="check" size={18} /></span></button>
          <button type="button" className="nx-text-btn" disabled={st === 'busy'} onClick={onClose}>Keyinroq</button>
        </>}
      </div>
    </VaultScreen>,
    document.body,
  );
}

export function FaceIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 8V6A2.5 2.5 0 0 1 6 3.5h2M16 3.5h2A2.5 2.5 0 0 1 20.5 6v2M20.5 16v2a2.5 2.5 0 0 1-2.5 2.5h-2M8 20.5H6A2.5 2.5 0 0 1 3.5 18v-2" />
      <path d="M8.6 9v1.5M15.4 9v1.5M12.2 9v3.6h-1M8.8 15.2c1.8 1.6 4.6 1.6 6.4 0" />
    </svg>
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
  adopted,
  cancelText = 'Bekor qilish',
}: {
  mode: 'set' | 'change' | 'off';
  currentText?: string;
  /** true qaytarsa — joriy PIN o'zi qabul qilindi, yangisi so'ralmaydi. */
  adopted?: () => boolean;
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
        onSuccess={() => (mode === 'off' || adopted?.() ? onClose(true) : go('new'))}
      />
    ) : step === 'new' ? (
      <PinPad
        key={`new-${round}`}
        title="Yangi PIN o'ylab toping"
        subtitle="4 ta raqam. Ilova ochilganda so'raladi."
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
            window.setTimeout(() => go('new'), 1900);
            return "PINlar mos kelmadi — qaytadan boshlaymiz.";
          }
          const r = await save(pin);
          if (r !== true) window.setTimeout(() => go('new'), 2300);
          return r;
        }}
        onSuccess={() => onClose(true)}
      />
    );

  // Portal: ota blokning backdrop-filter'i position:fixed oynani qirqib qo'ymasin.
  return createPortal(
    <VaultScreen label="PIN sozlamasi" onCancel={() => onClose(false)} cancelText={cancelText}>{pad}</VaultScreen>,
    document.body,
  );
}
