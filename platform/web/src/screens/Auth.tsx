// Kirish / ro'yxatdan o'tish: Google, email + parol, yoki mehmon sifatida davom etish.
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../state/account';
import { SocialLogin } from '../components/SocialLogin';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { type SkyPhase } from '../components/AuroraSky';
import { sfx } from '../engine/sfx';
import '../components/vela.css';
import './aurora-login.css';

type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; auto_select?: boolean; itp_support?: boolean }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
type AndroidAuth = { googleSignIn: (requestId: string, clientId: string) => void };
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
    AndroidAuth?: AndroidAuth;
    __salutAuthResolve?: (id: string, token: string) => void;
    __salutAuthReject?: (id: string, message: string) => void;
  }
}

let gisPromise: Promise<void> | null = null;
function loadGis(): Promise<void> {
  gisPromise ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisPromise = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Android ilovada: telefondagi Google hisobidan (Credential Manager) ID token. */
function androidGoogle(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = String(Date.now());
    window.__salutAuthResolve = (rid, token) => rid === id && resolve(token);
    window.__salutAuthReject = (rid, message) => rid === id && reject(new Error(message));
    window.AndroidAuth!.googleSignIn(id, clientId);
  });
}

const Icon = {
  user: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8" r="3.6" /><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" /></svg>,
  mail: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7 7.5 6 7.5-6" /></svg>,
  lock: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>,
  eye: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>,
  eyeOff: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.2 3.9M6.4 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" /></svg>,
  arrow: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
};

type Field = 'name' | 'email' | 'pass' | null;

/**
 * To'liq ekranli kirish / ro'yxatdan o'tish. Tepada jonli Vivi bilan gradient panel, pastda forma;
 * rejim almashganda panel sirpanib qarama-qarshi tomonga o'tadi (videodagi «sliding panel», vertikal).
 * Ochiq turganda pastki va yuqori menyular ko'rinmaydi (portal + to'liq qoplama), sahifa bir ekranga sig'adi.
 */
export function AuthScreen({ initial = 'register', onDone, onSkip, title }: { initial?: 'login' | 'register'; onDone: () => void; onSkip?: () => void; title?: string; backdrop?: boolean }) {
  const { me, signIn, signInGoogle } = useAccount();
  const [mode, setMode] = useState(initial);
  const [agree] = useState(true);
  const agreeRef = useRef(false);
  agreeRef.current = agree;
  const modeRef = useRef(initial);
  modeRef.current = mode;
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setErrorRaw] = useState<string | null>(null);
  const [phase, setPhase] = useState<SkyPhase>('idle');
  const [shake, setShake] = useState(0);
  const phaseTimer = useRef(0);
  /** Xato: osmon qizaradi, karta silkinadi, so'ng yana yashil. */
  const setError = (m: string | null) => {
    setErrorRaw(m);
    if (!m) return;
    sfx.error();
    setPhase('error');
    setShake((n) => n + 1);
    clearTimeout(phaseTimer.current);
    phaseTimer.current = window.setTimeout(() => setPhase((p) => (p === 'error' ? 'idle' : p)), 1700);
  };
  const [, setFocus] = useState<Field>(null);
  const [done, setDone] = useState(false);
  const gBtn = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => (timers.current.forEach(clearTimeout), clearTimeout(phaseTimer.current)), []);
  const clientId = me.googleClientId;
  const native = !!window.AndroidAuth;
  const login = mode === 'login';

  // Ochiq turganda orqadagi sahifa aylanmasin.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('auth-open');
    return () => {
      document.body.style.overflow = prev;
      document.documentElement.classList.remove('auth-open');
    };
  }, []);

  /** Muvaffaqiyat (videodagidek): tugma yashil «Tasdiqlandi» → «Kirilmoqda» → karta eriydi, ilova ochiladi. */
  const [leaving, setLeaving] = useState(false);
  const finish = () => {
    clearTimeout(phaseTimer.current);
    setErrorRaw(null);
    setPhase('flood');
    setDone(true);
    sfx.success();
    if (!motionAllowed()) return onDone();
    timers.current.push(window.setTimeout(() => (setLeaving(true), sfx.open()), 1100));
    timers.current.push(window.setTimeout(onDone, 1700));
  };

  const switchMode = () => {
    setErrorRaw(null);
    setMode(login ? 'register' : 'login');
  };

  useEffect(() => {
    if (!clientId || native) return;
    let alive = true;
    loadGis()
      .then(() => {
        if (!alive || !gBtn.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          itp_support: true,
          callback: async (r) => {
            setBusy(true);
            const err = await signInGoogle(r.credential);
            setBusy(false);
            if (err) setError(err);
            else finish();
          },
        });
        window.google.accounts.id.renderButton(gBtn.current, { theme: 'filled_black', size: 'large', shape: 'rectangular', text: 'continue_with', width: Math.min(360, gBtn.current.clientWidth || 320), locale: 'uz' });
      })
      .catch(() => alive && setError("Google bilan kirish yuklanmadi — email orqali kiring"));
    return () => {
      alive = false;
    };
  }, [clientId, native, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const nativeGoogle = async () => {
    if (!clientId) return;
    setBusy(true);
    setError(null);
    try {
      const token = await androidGoogle(clientId);
      const err = await signInGoogle(token);
      if (err) setError(err);
      else finish();
    } catch (e) {
      if (!/cancel/i.test(String((e as Error).message))) setError('Google bilan kirib bo\'lmadi — email orqali urinib ko\'ring');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!login && !agree) {
      setError("Ro'yxatdan o'tish uchun Foydalanish shartlari va savdo xavfi haqidagi ogohlantirishga rozilik bering.");
      return;
    }
    setBusy(true);
    setError(null);
    const err = await signIn(mode, email, password, name);
    setBusy(false);
    if (err) setError(err);
    else finish();
  };

  const hasSocial = !!(clientId || me.auth?.facebookAppId || me.auth?.appleClientId || me.auth?.telegramBot);
  const locked = !login && !agree;
  const tick = () => sfx.tick();
  return createPortal(
    <div className={`vl-screen vl-auth is-${phase} ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" aria-label={login ? 'Kirish' : "Ro'yxatdan o'tish"}>
      {onSkip && !done && (
        <button type="button" className="vl-close" onClick={onSkip} aria-label="Yopish">
          <Ic name="close" size={16} />
        </button>
      )}
      <div className="vl-wrap">
        <section className={`vl-card ${shake % 2 ? 'shake' : ''}`} key={`${mode}-${shake}`}>
          <span className="vl-logo" aria-hidden="true"><img src="./apex-badge.svg" alt="" width={22} height={22} /></span>
          <h1>{login ? 'ApexTrader’ga kirish' : title ?? 'Profil yaratish'}</h1>
          <p className="vl-sub">{done ? 'Hisob tasdiqlandi.' : login ? 'Signallar, balans va natijalar — bitta ilovada.' : 'Bir daqiqada hisob oching va signallarni oling.'}</p>

          {hasSocial && (
            <>
              <div className="vl-social">
                {me.auth?.telegramBot && <SocialLogin onDone={finish} onError={setError} />}
                {clientId &&
                  (native ? (
                    <button type="button" className="vl-sbtn" disabled={busy || done} onClick={nativeGoogle}>
                      <GoogleG /> Google bilan kirish
                    </button>
                  ) : (
                    <div className="vl-gslot gis-wrap" ref={gBtn} />
                  ))}
                {!me.auth?.telegramBot && <SocialLogin onDone={finish} onError={setError} />}
              </div>
              <div className="vl-or"><span>yoki email orqali</span></div>
            </>
          )}

          <form onSubmit={submit}>
            {!login && (
              <label className="vl-field">
                <div className="vl-label"><span>Ism</span></div>
                <input placeholder="Ismingiz" autoComplete="given-name" value={name} maxLength={40} onInput={tick} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            <label className="vl-field">
              <div className="vl-label"><span>Email</span></div>
              <input type="email" placeholder="siz@example.com" autoComplete="email" required value={email} onInput={tick} onFocus={() => setFocus('email')} onBlur={() => setFocus(null)} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="vl-field">
              <div className="vl-label"><span>Parol</span>{login && <span className="vl-muted">Kamida 8 belgi</span>}</div>
              <div className="vl-pass">
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder={login ? '••••••••' : 'Kamida 8 ta belgi'}
                  autoComplete={login ? 'current-password' : 'new-password'}
                  required
                  minLength={login ? 1 : 8}
                  value={password}
                  onInput={tick}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="vl-eye" aria-label={showPass ? 'Parolni yashirish' : "Parolni ko'rsatish"} onClick={() => setShowPass((v) => !v)}>
                  {showPass ? Icon.eyeOff : Icon.eye}
                </button>
              </div>
            </label>
            {error && <p className="vl-error" role="alert">{error}</p>}
            {done ? (
              <div className="vl-done">
                <span className="vl-ok">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  Tasdiqlandi
                </span>
                <button type="button" className="vl-btn" disabled><i className="vl-spin" /> Kirilmoqda</button>
              </div>
            ) : (
              <button type="submit" className="vl-btn ready" disabled={busy || locked}>
                {busy ? <><i className="vl-spin" /> Tekshirilmoqda</> : login ? 'Kirish' : 'Profil yaratish'}
              </button>
            )}
          </form>

          <p className="vl-foot">
            <span>
              {login ? 'Yangimisiz?' : 'Hisobingiz bormi?'}{' '}
              <button type="button" className="strong" onClick={switchMode} disabled={busy || done}>
                {login ? 'Hisob ochish' : 'Kirish'}
              </button>
              {onSkip && !done && (
                <>
                  {' · '}
                  <button type="button" onClick={onSkip}>Keyinroq</button>
                </>
              )}
            </span>
          </p>
        </section>
      </div>
    </div>,
    document.body,
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}
